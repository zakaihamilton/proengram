import "server-only";

import { createHash } from "node:crypto";

const GOOGLE_CLOUD_PLATFORM_SCOPE = "https://www.googleapis.com/auth/cloud-platform";
const MAX_SCANNED_CODE_POINTS = 50_000;
const ACCESS_TOKEN_SAFETY_WINDOW_MS = 60_000;

const CONFIGURATION_ERROR =
  "Google Drive content protection is not configured. Set up Google Model Armor before returning Google Drive content to assistants.";
const UNAVAILABLE_ERROR =
  "Google Drive content could not be checked safely. Try again after the content protection service is available.";
const BLOCKED_ERROR =
  "This Google Drive content did not pass the assistant safety check and was not returned.";

type ModelArmorConfig = {
  projectId: string;
  projectNumber: string;
  poolId: string;
  providerId: string;
  serviceAccountEmail: string;
  location: string;
  templateId: string;
};

type CachedAccessToken = {
  value: string;
  expiresAt: number;
};

type UnknownRecord = Record<string, unknown>;

const accessTokenCache = new Map<string, CachedAccessToken>();
const pendingAccessTokens = new Map<string, Promise<CachedAccessToken>>();

function configuredValue(name: string): string | null {
  const value = process.env[name]?.trim();
  return value ? value : null;
}

function getConfig(): ModelArmorConfig | null {
  const projectId = configuredValue("GOOGLE_DRIVE_MODEL_ARMOR_PROJECT_ID");
  const projectNumber = configuredValue("GOOGLE_DRIVE_MODEL_ARMOR_PROJECT_NUMBER");
  const poolId = configuredValue("GOOGLE_DRIVE_MODEL_ARMOR_POOL_ID");
  const providerId = configuredValue("GOOGLE_DRIVE_MODEL_ARMOR_PROVIDER_ID");
  const serviceAccountEmail = configuredValue("GOOGLE_DRIVE_MODEL_ARMOR_SERVICE_ACCOUNT");
  const location = configuredValue("GOOGLE_DRIVE_MODEL_ARMOR_LOCATION");
  const templateId = configuredValue("GOOGLE_DRIVE_MODEL_ARMOR_TEMPLATE_ID");

  if (
    !projectId ||
    !projectNumber ||
    !poolId ||
    !providerId ||
    !serviceAccountEmail ||
    !location ||
    !templateId ||
    location === "global"
  ) {
    return null;
  }

  return {
    projectId,
    projectNumber,
    poolId,
    providerId,
    serviceAccountEmail,
    location,
    templateId,
  };
}

export function isGoogleDriveModelArmorConfigured(): boolean {
  return getConfig() !== null;
}

function countCodePointsUpToLimit(text: string, limit: number): number {
  let count = 0;
  for (const _character of text) {
    count += 1;
    if (count > limit) return count;
  }
  return count;
}

function tokenCacheKey(oidcToken: string, config: ModelArmorConfig): string {
  const tokenDigest = createHash("sha256").update(oidcToken).digest("base64url");
  return [
    config.projectNumber,
    config.poolId,
    config.providerId,
    config.serviceAccountEmail,
    tokenDigest,
  ].join(":");
}

async function responseJson(response: Response): Promise<UnknownRecord | null> {
  try {
    const value: unknown = await response.json();
    return value && typeof value === "object" && !Array.isArray(value)
      ? (value as UnknownRecord)
      : null;
  } catch {
    return null;
  }
}

async function fetchGoogleCloudAccessToken(
  oidcToken: string,
  config: ModelArmorConfig,
): Promise<CachedAccessToken> {
  const workloadIdentityAudience =
    `//iam.googleapis.com/projects/${config.projectNumber}/locations/global/` +
    `workloadIdentityPools/${config.poolId}/providers/${config.providerId}`;
  const tokenExchangeBody = new URLSearchParams({
    grant_type: "urn:ietf:params:oauth:grant-type:token-exchange",
    audience: workloadIdentityAudience,
    requested_token_type: "urn:ietf:params:oauth:token-type:access_token",
    subject_token_type: "urn:ietf:params:oauth:token-type:jwt",
    subject_token: oidcToken,
    scope: GOOGLE_CLOUD_PLATFORM_SCOPE,
  });

  const federatedResponse = await fetch("https://sts.googleapis.com/v1/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: tokenExchangeBody,
    cache: "no-store",
    signal: AbortSignal.timeout(15_000),
  });
  if (!federatedResponse.ok) throw new Error(UNAVAILABLE_ERROR);
  const federatedResult = await responseJson(federatedResponse);
  const federatedAccessToken = federatedResult?.access_token;
  if (typeof federatedAccessToken !== "string" || !federatedAccessToken) {
    throw new Error(UNAVAILABLE_ERROR);
  }

  const serviceAccount = encodeURIComponent(config.serviceAccountEmail);
  const impersonationResponse = await fetch(
    `https://iamcredentials.googleapis.com/v1/projects/-/serviceAccounts/${serviceAccount}:generateAccessToken`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${federatedAccessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        scope: [GOOGLE_CLOUD_PLATFORM_SCOPE],
        lifetime: "900s",
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    },
  );
  if (!impersonationResponse.ok) throw new Error(UNAVAILABLE_ERROR);
  const impersonationResult = await responseJson(impersonationResponse);
  const accessToken = impersonationResult?.accessToken;
  const expireTime = impersonationResult?.expireTime;
  if (typeof accessToken !== "string" || !accessToken || typeof expireTime !== "string") {
    throw new Error(UNAVAILABLE_ERROR);
  }

  const expiresAt = new Date(expireTime).getTime();
  if (!Number.isFinite(expiresAt)) throw new Error(UNAVAILABLE_ERROR);
  return { value: accessToken, expiresAt };
}

async function getGoogleCloudAccessToken(
  oidcToken: string,
  config: ModelArmorConfig,
): Promise<string> {
  const key = tokenCacheKey(oidcToken, config);
  const now = Date.now();
  for (const [cachedKey, token] of accessTokenCache) {
    if (token.expiresAt - ACCESS_TOKEN_SAFETY_WINDOW_MS <= now) {
      accessTokenCache.delete(cachedKey);
    }
  }
  const cached = accessTokenCache.get(key);
  if (cached && cached.expiresAt - ACCESS_TOKEN_SAFETY_WINDOW_MS > now) {
    return cached.value;
  }

  let pending = pendingAccessTokens.get(key);
  if (!pending) {
    pending = fetchGoogleCloudAccessToken(oidcToken, config)
      .then((value) => {
        accessTokenCache.set(key, value);
        return value;
      })
      .finally(() => pendingAccessTokens.delete(key));
    pendingAccessTokens.set(key, pending);
  }

  return (await pending).value;
}

function getPromptInjectionFilterResult(result: UnknownRecord): UnknownRecord | null {
  const filterResults = result.filterResults;
  if (!filterResults || typeof filterResults !== "object" || Array.isArray(filterResults)) {
    return null;
  }
  const injection = (filterResults as UnknownRecord).pi_and_jailbreak;
  if (!injection || typeof injection !== "object" || Array.isArray(injection)) return null;
  const filterResult = (injection as UnknownRecord).piAndJailbreakFilterResult;
  return filterResult && typeof filterResult === "object" && !Array.isArray(filterResult)
    ? (filterResult as UnknownRecord)
    : null;
}

async function sanitizeText(
  text: string,
  oidcToken: string | null | undefined,
  config: ModelArmorConfig,
): Promise<void> {
  if (!oidcToken?.trim()) throw new Error(CONFIGURATION_ERROR);

  const tokenCount = countCodePointsUpToLimit(text, MAX_SCANNED_CODE_POINTS);
  if (tokenCount > MAX_SCANNED_CODE_POINTS) throw new Error(UNAVAILABLE_ERROR);
  if (!text.trim()) return;

  let accessToken: string;
  try {
    accessToken = await getGoogleCloudAccessToken(oidcToken.trim(), config);
  } catch {
    throw new Error(UNAVAILABLE_ERROR);
  }

  const endpoint =
    `https://modelarmor.${encodeURIComponent(config.location)}.rep.googleapis.com/v1/` +
    `projects/${encodeURIComponent(config.projectId)}/locations/${encodeURIComponent(config.location)}/` +
    `templates/${encodeURIComponent(config.templateId)}:sanitizeUserPrompt`;
  let response: Response;
  try {
    response = await fetch(endpoint, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        userPromptData: { text },
        multiLanguageDetectionMetadata: { enableMultiLanguageDetection: true },
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    throw new Error(UNAVAILABLE_ERROR);
  }

  if (!response.ok) throw new Error(UNAVAILABLE_ERROR);
  const body = await responseJson(response);
  const result = body?.sanitizationResult;
  if (!result || typeof result !== "object" || Array.isArray(result)) {
    throw new Error(UNAVAILABLE_ERROR);
  }

  const sanitizationResult = result as UnknownRecord;
  const injectionResult = getPromptInjectionFilterResult(sanitizationResult);
  if (
    sanitizationResult.invocationResult !== "SUCCESS" ||
    sanitizationResult.filterMatchState !== "NO_MATCH_FOUND" ||
    injectionResult?.executionState !== "EXECUTION_SUCCESS" ||
    injectionResult.matchState !== "NO_MATCH_FOUND"
  ) {
    throw new Error(
      sanitizationResult.filterMatchState === "MATCH_FOUND" ||
        injectionResult?.matchState === "MATCH_FOUND"
        ? BLOCKED_ERROR
        : UNAVAILABLE_ERROR,
    );
  }
}

/**
 * Screen every text field before MCP returns it to an assistant.
 * Content that cannot be screened within Model Armor's supported bounds fails closed.
 */
export async function assertGoogleDriveContentSafeForAssistant(
  value: unknown,
  oidcToken: string | null | undefined,
): Promise<void> {
  const configured = getConfig();
  if (!configured) throw new Error(CONFIGURATION_ERROR);
  const config: ModelArmorConfig = configured;

  async function inspect(current: unknown): Promise<void> {
    if (typeof current === "string") {
      await sanitizeText(current, oidcToken, config);
      return;
    }
    if (Array.isArray(current)) {
      for (let index = 0; index < current.length; index += 5) {
        await Promise.all(current.slice(index, index + 5).map(inspect));
      }
      return;
    }
    if (!current || typeof current !== "object") return;

    const entries = Object.entries(current as UnknownRecord);
    const textFields = entries.flatMap(([key, entry]) =>
      typeof entry === "string" ? [`${key}: ${entry}`] : [],
    );
    if (textFields.length) await sanitizeText(textFields.join("\n"), oidcToken, config);
    for (const [, entry] of entries) {
      if (typeof entry !== "string") await inspect(entry);
    }
  }

  await inspect(value);
}
