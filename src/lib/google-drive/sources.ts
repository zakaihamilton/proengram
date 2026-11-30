import "server-only";

import { randomUUID } from "node:crypto";
import { writeActivity } from "@/lib/db/brain";
import { getPool } from "@/lib/db/pool";
import { withDatabaseTransaction } from "@/lib/db/transaction";
import { getGoogleDriveAccessToken } from "./accounts";
import {
  type GoogleDriveFolder,
  type GoogleDriveSummary,
  listGoogleDriveFolders,
  listGoogleSharedDrives,
} from "./drive-api";
import { purgeGoogleDriveSources } from "./purge";

export type GoogleDriveSource = {
  id: string;
  driveId: string;
  driveName: string;
  selectedFolderIds: string[];
  status: "active" | "disabled" | "needs_auth";
};

function mapSource(row: Record<string, unknown>): GoogleDriveSource {
  const folderIds = Array.isArray(row.selected_folder_ids)
    ? row.selected_folder_ids.filter((value): value is string => typeof value === "string")
    : [];
  return {
    id: String(row.id),
    driveId: String(row.drive_id),
    driveName: String(row.drive_name),
    selectedFolderIds: folderIds,
    status: row.status as GoogleDriveSource["status"],
  };
}

export async function listGoogleDriveSources(organizationId: string): Promise<GoogleDriveSource[]> {
  const pool = await getPool();
  if (!pool) return [];
  const result = await pool.query(
    `SELECT id, drive_id, drive_name, selected_folder_ids, status
       FROM google_drive_sources
      WHERE organization_id = $1
      ORDER BY drive_name, created_at`,
    [organizationId],
  );
  return result.rows.map(mapSource);
}

export async function getGoogleDriveSource(
  organizationId: string,
  sourceId: string,
): Promise<GoogleDriveSource | null> {
  const pool = await getPool();
  if (!pool) throw new Error("Nanogres PostgreSQL is not configured.");
  const result = await pool.query(
    `SELECT source.id, source.drive_id, source.drive_name, source.selected_folder_ids, source.status
       FROM google_drive_sources AS source
       JOIN google_drive_accounts AS account
         ON account.organization_id = source.organization_id
      WHERE source.organization_id = $1 AND source.id = $2
        AND source.status = 'active' AND account.status = 'active'
      LIMIT 1`,
    [organizationId, sourceId],
  );
  return result.rows[0] ? mapSource(result.rows[0]) : null;
}

export async function listAvailableGoogleSharedDrives(
  organizationId: string,
): Promise<GoogleDriveSummary[]> {
  return listGoogleSharedDrives(await getGoogleDriveAccessToken(organizationId));
}

async function listAvailableGoogleDriveFolders(
  organizationId: string,
  driveId: string,
): Promise<GoogleDriveFolder[]> {
  const available = await listAvailableGoogleSharedDrives(organizationId);
  if (!available.some((drive) => drive.id === driveId)) {
    throw new Error("The selected Shared Drive is not available to the connected account.");
  }
  return listGoogleDriveFolders(await getGoogleDriveAccessToken(organizationId), driveId);
}

export async function addGoogleDriveSource(input: {
  organizationId: string;
  subjectId: string;
  driveId: string;
  folderIds: string[];
  companySharingConsentVersion: "2026-11-30-live-v1";
}): Promise<string> {
  const drives = await listAvailableGoogleSharedDrives(input.organizationId);
  const drive = drives.find((item) => item.id === input.driveId);
  if (!drive) {
    throw new Error("The selected Shared Drive is not available to the connected account.");
  }
  const folderIds = [...new Set(input.folderIds.map((id) => id.trim()).filter(Boolean))];
  const folders = folderIds.length
    ? await listAvailableGoogleDriveFolders(input.organizationId, input.driveId)
    : [];
  if (folderIds.some((id) => !folders.some((folder) => folder.id === id))) {
    throw new Error("One or more selected folders are not in the chosen Shared Drive.");
  }
  return withDatabaseTransaction(async (client) => {
    const result = await client.query<{ id: string }>(
      `INSERT INTO google_drive_sources
        (id, organization_id, drive_id, drive_name, selected_folder_ids, status, updated_by_subject_id)
       VALUES ($1, $2, $3, $4, $5::jsonb, 'active', $6)
       ON CONFLICT (organization_id, drive_id) DO UPDATE SET
         drive_name = EXCLUDED.drive_name,
         selected_folder_ids = EXCLUDED.selected_folder_ids,
         status = 'active',
         change_page_token = NULL,
         last_synced_at = NULL,
         updated_by_subject_id = EXCLUDED.updated_by_subject_id,
         updated_at = now()
       RETURNING id`,
      [
        randomUUID(),
        input.organizationId,
        drive.id,
        drive.name,
        JSON.stringify(folderIds),
        input.subjectId,
      ],
    );
    const sourceId = result.rows[0]?.id;
    if (!sourceId) throw new Error("The Google Drive source could not be saved.");
    await purgeGoogleDriveSources(client, input.organizationId, [sourceId]);
    await writeActivity(client, {
      id: randomUUID(),
      organizationId: input.organizationId,
      actorSubjectId: input.subjectId,
      action: "source:manage",
      itemKind: "google_drive_source",
      summary: "Selected a Google Drive source for live company search.",
      metadata: {
        folderCount: folderIds.length,
        companySharingConsentVersion: input.companySharingConsentVersion,
      },
    });
    return sourceId;
  });
}

export async function removeGoogleDriveSource(input: {
  organizationId: string;
  subjectId: string;
  sourceId: string;
}): Promise<void> {
  await withDatabaseTransaction(async (client) => {
    const source = await client.query<{ id: string }>(
      `SELECT id FROM google_drive_sources
        WHERE id = $1 AND organization_id = $2 FOR UPDATE`,
      [input.sourceId, input.organizationId],
    );
    if (!source.rows[0]) throw new Error("The Google Drive source was not found.");
    await purgeGoogleDriveSources(client, input.organizationId, [input.sourceId], true);
    await writeActivity(client, {
      id: randomUUID(),
      organizationId: input.organizationId,
      actorSubjectId: input.subjectId,
      action: "source:manage",
      itemKind: "google_drive_source",
      summary: "Removed a Google Drive source from live company search.",
    });
  });
}
