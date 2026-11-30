import "server-only";

import { randomUUID } from "node:crypto";
import { writeActivity } from "@/lib/db/brain";
import { getPool } from "@/lib/db/pool";
import { withDatabaseTransaction } from "@/lib/db/transaction";
import {
  type GoogleDriveProfile,
  GoogleDriveReauthorizationRequiredError,
  type GoogleDriveToken,
  getGoogleDriveOAuthConfiguration,
  refreshGoogleDriveAccessToken,
  revokeGoogleDriveAuthorization,
} from "./oauth";
import { purgeGoogleDriveSources } from "./purge";
import {
  decryptGoogleDriveToken,
  encryptGoogleDriveToken,
  isGoogleDriveTokenEncryptionConfigured,
} from "./token-crypto";

type GoogleDriveAccountRow = {
  id: string;
  organization_id: string;
  google_subject: string;
  google_email: string;
  access_token_ciphertext: string;
  refresh_token_ciphertext: string;
  access_token_expires_at: Date | string;
  status: "active" | "reauthorize_required";
  connected_by_subject_id: string;
  created_at: Date | string;
};

type GoogleDriveAccountConnection = {
  email: string;
  status: "active" | "reauthorize_required";
  createdAt: string;
};

function timestamp(value: Date | string): number {
  return new Date(value).getTime();
}

export function isGoogleDriveConfigured(): boolean {
  try {
    getGoogleDriveOAuthConfiguration();
    return isGoogleDriveTokenEncryptionConfigured();
  } catch {
    return false;
  }
}

export async function connectGoogleDriveAccount(input: {
  organizationId: string;
  subjectId: string;
  profile: GoogleDriveProfile;
  token: GoogleDriveToken;
}): Promise<void> {
  if (!isGoogleDriveConfigured()) throw new Error("Google Drive OAuth is not configured.");
  const pool = await getPool();
  if (!pool) throw new Error("Nanogres PostgreSQL is not configured.");
  const previousResult = await pool.query<{
    google_subject: string;
    refresh_token_ciphertext: string;
  }>(
    `SELECT google_subject, refresh_token_ciphertext FROM google_drive_accounts
      WHERE organization_id = $1 LIMIT 1`,
    [input.organizationId],
  );
  const previous = previousResult.rows[0];
  if (
    previous &&
    previous.google_subject !== input.profile.subject &&
    previous.refresh_token_ciphertext
  ) {
    try {
      await revokeGoogleDriveAuthorization(
        decryptGoogleDriveToken(previous.refresh_token_ciphertext),
      );
    } catch {
      // The old account is removed from ProEngram even if remote revocation fails.
    }
  }
  await withDatabaseTransaction(async (client) => {
    const existingResult = await client.query<{
      id: string;
      google_subject: string;
      refresh_token_ciphertext: string;
      status: "active" | "reauthorize_required";
    }>(
      `SELECT id, google_subject, refresh_token_ciphertext, status
         FROM google_drive_accounts
        WHERE organization_id = $1
        FOR UPDATE`,
      [input.organizationId],
    );
    const existing = existingResult.rows[0];
    const sourceResult = await client.query<{ id: string }>(
      `SELECT id FROM google_drive_sources WHERE organization_id = $1 FOR UPDATE`,
      [input.organizationId],
    );
    if (
      !existing ||
      existing.google_subject !== input.profile.subject ||
      existing.refresh_token_ciphertext === "" ||
      existing.status !== "active"
    ) {
      await purgeGoogleDriveSources(
        client,
        input.organizationId,
        sourceResult.rows.map((row) => row.id),
        true,
      );
      if (existing) {
        await client.query(
          `DELETE FROM activity_events
            WHERE organization_id = $1 AND item_kind = 'google_drive_account' AND item_id = $2`,
          [input.organizationId, existing.id],
        );
      }
    } else {
      await purgeGoogleDriveSources(
        client,
        input.organizationId,
        sourceResult.rows.map((row) => row.id),
      );
    }
    const result = await client.query<{ id: string }>(
      `INSERT INTO google_drive_accounts
        (id, organization_id, google_subject, google_email, access_token_ciphertext,
         refresh_token_ciphertext, access_token_expires_at, status, connected_by_subject_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7, 'active', $8)
       ON CONFLICT (organization_id) DO UPDATE SET
         google_subject = EXCLUDED.google_subject,
         google_email = EXCLUDED.google_email,
         access_token_ciphertext = EXCLUDED.access_token_ciphertext,
         refresh_token_ciphertext = EXCLUDED.refresh_token_ciphertext,
         access_token_expires_at = EXCLUDED.access_token_expires_at,
         status = 'active',
         connected_by_subject_id = EXCLUDED.connected_by_subject_id,
         updated_at = now()
       RETURNING id`,
      [
        randomUUID(),
        input.organizationId,
        input.profile.subject,
        input.profile.email,
        encryptGoogleDriveToken(input.token.accessToken),
        encryptGoogleDriveToken(input.token.refreshToken),
        input.token.accessTokenExpiresAt,
        input.subjectId,
      ],
    );
    const accountId = result.rows[0]?.id;
    if (!accountId) throw new Error("Google Drive account could not be saved.");
    await client.query(
      `UPDATE google_drive_sources
          SET status = 'active', change_page_token = NULL, last_synced_at = NULL, updated_at = now()
        WHERE organization_id = $1 AND status = 'needs_auth'`,
      [input.organizationId],
    );
    await writeActivity(client, {
      id: randomUUID(),
      organizationId: input.organizationId,
      actorSubjectId: input.subjectId,
      action: "source:manage",
      itemKind: "google_drive_account",
      summary: "Connected a Google Drive account.",
    });
  });
}

export async function getGoogleDriveAccountConnection(
  organizationId: string,
): Promise<GoogleDriveAccountConnection | null> {
  const pool = await getPool();
  if (!pool) return null;
  const result = await pool.query(
    `SELECT google_email, status, created_at
       FROM google_drive_accounts
      WHERE organization_id = $1
      LIMIT 1`,
    [organizationId],
  );
  const row = result.rows[0] as
    | {
        google_email: string;
        status: GoogleDriveAccountConnection["status"];
        created_at: Date | string;
      }
    | undefined;
  return row
    ? {
        email: row.google_email,
        status: row.status,
        createdAt: new Date(row.created_at).toISOString(),
      }
    : null;
}

export async function getGoogleDriveAccessToken(organizationId: string): Promise<string> {
  const outcome = await withDatabaseTransaction(async (client) => {
    const result = await client.query<GoogleDriveAccountRow>(
      `SELECT * FROM google_drive_accounts
        WHERE organization_id = $1
        FOR UPDATE`,
      [organizationId],
    );
    const account = result.rows[0];
    if (account?.status !== "active") {
      throw new Error("Reconnect Google Drive in Settings before searching this source.");
    }
    if (timestamp(account.access_token_expires_at) > Date.now() + 60_000) {
      return { accessToken: decryptGoogleDriveToken(account.access_token_ciphertext), error: null };
    }

    let refreshed: Awaited<ReturnType<typeof refreshGoogleDriveAccessToken>>;
    try {
      refreshed = await refreshGoogleDriveAccessToken(
        decryptGoogleDriveToken(account.refresh_token_ciphertext),
      );
    } catch (error) {
      if (!(error instanceof GoogleDriveReauthorizationRequiredError)) throw error;
      const sources = await client.query<{ id: string }>(
        `SELECT id FROM google_drive_sources WHERE organization_id = $1 FOR UPDATE`,
        [organizationId],
      );
      await purgeGoogleDriveSources(
        client,
        organizationId,
        sources.rows.map((row) => row.id),
        true,
      );
      await client.query(
        `DELETE FROM activity_events
          WHERE organization_id = $1 AND item_kind = 'google_drive_account' AND item_id = $2`,
        [organizationId, account.id],
      );
      await client.query(`DELETE FROM google_drive_accounts WHERE id = $1`, [account.id]);
      return { accessToken: null, error };
    }

    await client.query(
      `UPDATE google_drive_accounts
          SET access_token_ciphertext = $2,
              access_token_expires_at = $3,
              updated_at = now()
        WHERE id = $1`,
      [account.id, encryptGoogleDriveToken(refreshed.accessToken), refreshed.accessTokenExpiresAt],
    );
    return { accessToken: refreshed.accessToken, error: null };
  });
  if (outcome.error) throw outcome.error;
  if (outcome.accessToken === null) {
    throw new Error("Google Drive access token could not be refreshed.");
  }
  return outcome.accessToken;
}

export async function disconnectGoogleDriveAccount(input: {
  organizationId: string;
  subjectId: string;
}): Promise<void> {
  const pool = await getPool();
  if (!pool) throw new Error("Nanogres PostgreSQL is not configured.");
  const result = await pool.query<GoogleDriveAccountRow>(
    `SELECT * FROM google_drive_accounts WHERE organization_id = $1 LIMIT 1`,
    [input.organizationId],
  );
  const account = result.rows[0];
  if (account?.refresh_token_ciphertext) {
    try {
      await revokeGoogleDriveAuthorization(
        decryptGoogleDriveToken(account.refresh_token_ciphertext),
      );
    } catch {
      // Continue removing the local grant even if Google has already revoked the token.
    }
  }

  await withDatabaseTransaction(async (client) => {
    const sourceResult = await client.query<{ id: string }>(
      `SELECT id FROM google_drive_sources WHERE organization_id = $1 FOR UPDATE`,
      [input.organizationId],
    );
    await purgeGoogleDriveSources(
      client,
      input.organizationId,
      sourceResult.rows.map((row) => row.id),
      true,
    );
    if (account) {
      await client.query(
        `DELETE FROM activity_events
          WHERE organization_id = $1 AND item_kind = 'google_drive_account' AND item_id = $2`,
        [input.organizationId, account.id],
      );
    }
    await client.query(
      `DELETE FROM google_drive_accounts WHERE organization_id = $1`,
      [input.organizationId],
    );
    await writeActivity(client, {
      id: randomUUID(),
      organizationId: input.organizationId,
      actorSubjectId: input.subjectId,
      action: "source:manage",
      itemKind: "google_drive_account",
      summary: "Disconnected Google Drive and removed its selected sources.",
    });
  }, pool);
}
