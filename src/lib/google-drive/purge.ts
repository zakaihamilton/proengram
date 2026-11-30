import "server-only";

import type { PoolClient } from "pg";

export async function purgeGoogleDriveSources(
  client: PoolClient,
  organizationId: string,
  sourceIds: string[],
  removeSourceRecords = false,
): Promise<void> {
  if (sourceIds.length === 0) return;

  await client.query(
    `DELETE FROM brain_items
      WHERE organization_id = $1 AND source_id = ANY($2::uuid[])
        AND kind = 'google_drive_document'`,
    [organizationId, sourceIds],
  );
  await client.query(
    `DELETE FROM source_syncs
      WHERE organization_id = $1 AND source = 'google_drive' AND source_id = ANY($2::uuid[])`,
    [organizationId, sourceIds],
  );
  await client.query(
    `DELETE FROM activity_events
      WHERE organization_id = $1
        AND item_kind IN ('google_drive_source', 'google_drive_document')
        AND item_id = ANY($2::text[])`,
    [organizationId, sourceIds],
  );

  if (removeSourceRecords) {
    await client.query(
      `DELETE FROM google_drive_sources
        WHERE organization_id = $1 AND id = ANY($2::uuid[])`,
      [organizationId, sourceIds],
    );
  } else {
    await client.query(
      `DELETE FROM google_drive_file_states
        WHERE organization_id = $1 AND source_id = ANY($2::uuid[])`,
      [organizationId, sourceIds],
    );
  }
}
