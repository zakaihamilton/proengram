import { getMcpResourceUri, getPublicOrigin } from "@/lib/auth/config";
import { authorizeAppAction, type ProEngramIdentity } from "@/lib/auth/session";
import { isDatabaseConfigured } from "@/lib/db/pool";
import { listGitHubAccountConnections } from "@/lib/github/connections";
import {
  isGitHubConfigured,
  listGitHubAccountRepositories,
  listGitHubRepositorySources,
} from "@/lib/github/github";
import {
  getGoogleDriveAccessToken,
  getGoogleDriveAccountConnection,
  isGoogleDriveConfigured,
  listAvailableGoogleSharedDrives,
  listGoogleDriveSources,
} from "@/lib/google-drive/connections";
import { listGoogleDriveFolders } from "@/lib/google-drive/drive-api";
import { isGoogleDriveModelArmorConfigured } from "@/lib/google-drive/model-armor";

export type SettingsSearchParams = Record<string, string | string[] | undefined>;

export type SettingsAlertsData = {
  githubState?: string;
  githubConnectionState?: string;
  githubRepositoryState?: string;
  githubWebhookState?: string;
  githubAccountState?: string;
  count?: string;
  googleDriveConnectionState?: string;
  googleDriveSourceState?: string;
};

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export function loadSettingsAlerts(params: SettingsSearchParams): SettingsAlertsData {
  return {
    githubState: first(params.github),
    githubConnectionState: first(params.githubConnection),
    githubRepositoryState: first(params.githubRepository),
    githubWebhookState: first(params.githubWebhook),
    githubAccountState: first(params.githubAccount),
    count: first(params.count),
    googleDriveConnectionState: first(params.googleDriveConnection),
    googleDriveSourceState: first(params.googleDriveSource),
  };
}

export async function loadConnectionSettingsBase(identity: ProEngramIdentity) {
  const [canManageSources, canSyncSources] = await Promise.all([
    authorizeAppAction(identity, "source:manage").catch(() => false),
    authorizeAppAction(identity, "source:sync").catch(() => false),
  ]);

  return {
    canManageSources,
    canSyncSources,
    dashboardAuthReady: Boolean(
      process.env.PERMINISTER_DASHBOARD_CLIENT_ID &&
        process.env.PERMINISTER_DASHBOARD_CLIENT_SECRET,
    ),
    mcpAuthReady: Boolean(
      process.env.PERMINISTER_MCP_CLIENT_ID && process.env.PERMINISTER_MCP_CLIENT_SECRET,
    ),
    githubOAuthReady: isGitHubConfigured(),
    googleDriveReady: isGoogleDriveConfigured(),
    googleDriveModelArmorReady: isGoogleDriveModelArmorConfigured(),
    databaseReady: isDatabaseConfigured(),
    mcpUrl: getMcpResourceUri(),
    githubCallbackUrl: new URL("/auth/github/callback", getPublicOrigin()).toString(),
    googleDriveCallbackUrl: new URL("/auth/google-drive/callback", getPublicOrigin()).toString(),
  };
}

export async function loadSettingsOverviewData(identity: ProEngramIdentity) {
  const base = await loadConnectionSettingsBase(identity);
  const organizationId = identity.organization.organizationId;
  const [githubAccounts, githubSources, googleDriveAccount, googleDriveSources] = base.databaseReady
    ? await Promise.all([
        listGitHubAccountConnections(organizationId).catch(() => []),
        listGitHubRepositorySources(organizationId).catch(() => []),
        getGoogleDriveAccountConnection(organizationId).catch(() => null),
        listGoogleDriveSources(organizationId).catch(() => []),
      ])
    : [[], [], null, []];

  return {
    ...base,
    githubAccounts,
    githubSources,
    googleDriveAccount,
    googleDriveSources,
  };
}

export async function loadGitHubSettingsData(identity: ProEngramIdentity) {
  const base = await loadConnectionSettingsBase(identity);
  const organizationId = identity.organization.organizationId;
  const [githubAccounts, githubSources] = base.databaseReady
    ? await Promise.all([
        listGitHubAccountConnections(organizationId).catch(() => []),
        listGitHubRepositorySources(organizationId).catch(() => []),
      ])
    : [[], []];

  const activeSources = githubSources.filter((source) => source.status === "active");
  const connectedRepositories = new Set(
    activeSources.map((source) => `${source.owner}/${source.repository}`.toLowerCase()),
  );
  const repositoryChoices = new Map<
    string,
    { repositories: Awaited<ReturnType<typeof listGitHubAccountRepositories>>; error: boolean }
  >();

  if (base.canManageSources && base.githubOAuthReady && base.databaseReady) {
    const choices = await Promise.all(
      githubAccounts.map(async (account) => {
        if (account.status !== "active") {
          return { accountId: account.id, repositories: [], error: false };
        }
        try {
          return {
            accountId: account.id,
            repositories: await listGitHubAccountRepositories(organizationId, account.id),
            error: false,
          };
        } catch {
          return { accountId: account.id, repositories: [], error: true };
        }
      }),
    );
    for (const choice of choices) repositoryChoices.set(choice.accountId, choice);
  }

  return {
    ...base,
    githubAccounts,
    githubSources,
    activeSources,
    connectedRepositories,
    repositoryChoices,
    connected: base.githubOAuthReady && activeSources.length > 0,
  };
}

export async function loadGoogleDriveSettingsData(identity: ProEngramIdentity) {
  const base = await loadConnectionSettingsBase(identity);
  const organizationId = identity.organization.organizationId;
  const [googleDriveAccount, googleDriveSources] = base.databaseReady
    ? await Promise.all([
        getGoogleDriveAccountConnection(organizationId).catch(() => null),
        listGoogleDriveSources(organizationId).catch(() => []),
      ])
    : [null, []];

  let googleDrives: Awaited<ReturnType<typeof listAvailableGoogleSharedDrives>> = [];
  let googleDriveFolders = new Map<string, Awaited<ReturnType<typeof listGoogleDriveFolders>>>();
  let googleDriveListingError = false;

  if (
    base.canManageSources &&
    base.googleDriveReady &&
    base.databaseReady &&
    googleDriveAccount?.status === "active"
  ) {
    try {
      const accessToken = await getGoogleDriveAccessToken(organizationId);
      googleDrives = await listAvailableGoogleSharedDrives(organizationId);
      const folders = await Promise.all(
        googleDrives.map(
          async (drive) =>
            [
              drive.id,
              await listGoogleDriveFolders(accessToken, drive.id).catch(() => []),
            ] as const,
        ),
      );
      googleDriveFolders = new Map(folders);
    } catch {
      googleDriveListingError = true;
    }
  }

  return {
    ...base,
    googleDriveAccount,
    googleDriveSources,
    googleDrives,
    googleDriveFolders,
    googleDriveListingError,
  };
}

export type SettingsOverviewData = Awaited<ReturnType<typeof loadSettingsOverviewData>>;
export type GitHubSettingsData = Awaited<ReturnType<typeof loadGitHubSettingsData>>;
export type GoogleDriveSettingsData = Awaited<ReturnType<typeof loadGoogleDriveSettingsData>>;
