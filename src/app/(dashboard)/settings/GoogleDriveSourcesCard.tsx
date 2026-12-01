import Link from "next/link";
import { Badge, Card } from "panel-frame-ui";
import type { listGoogleDriveFolders } from "@/lib/google-drive/drive-api";
import {
  addGoogleDriveSourceAction,
  disconnectGoogleDriveAction,
  removeGoogleDriveSourceAction,
} from "./actions";
import { ConfirmedActionForm } from "./ConfirmedActionForm";
import { ConnectionStatusList } from "./ConnectionPrimitives";
import type { GoogleDriveSettingsData } from "./load-settings-data";

function folderDisplayPath(
  folderId: string,
  folders: Awaited<ReturnType<typeof listGoogleDriveFolders>>,
): string {
  const byId = new Map(folders.map((folder) => [folder.id, folder]));
  const names: string[] = [];
  const visited = new Set<string>();
  let current = byId.get(folderId);
  while (current && !visited.has(current.id)) {
    visited.add(current.id);
    names.push(current.name);
    current = current.parents.map((parent) => byId.get(parent)).find(Boolean);
  }
  return names.reverse().join(" / ") || folderId;
}

export function GoogleDriveSourcesCard({
  organizationName,
  data,
}: {
  organizationName: string;
  data: GoogleDriveSettingsData;
}) {
  const {
    canManageSources,
    googleDriveReady,
    databaseReady,
    googleDriveAccount,
    googleDriveSources,
    googleDrives,
    googleDriveFolders,
    googleDriveListingError,
  } = data;
  const activeSourceCount = googleDriveSources.filter(
    (source) => source.status === "active",
  ).length;

  return (
    <Card className="connection-card">
      <Badge tone={googleDriveAccount?.status === "active" ? "success" : "warning"}>
        {googleDriveAccount?.status === "active"
          ? "Account connected"
          : googleDriveAccount?.status === "reauthorize_required"
            ? "Reconnect needed"
            : googleDriveReady
              ? "Not connected"
              : "Needs setup"}
      </Badge>
      <h2>Google Drive sources for {organizationName}</h2>
      <p>
        Connect an organization Google account and choose Shared Drives or folders that ProEngram
        can search live through Google&apos;s Drive MCP server.
      </p>
      <p className="metric-note">
        ProEngram stores the encrypted OAuth authorization and your selected source IDs. It does not
        sync, cache, or save Drive file contents, search snippets, embeddings, or revision copies.
        Requested files are read live from Google and returned to the connected assistant for that
        request; ProEngram does not send Drive text to an additional screening service.
      </p>
      <p className="metric-note">
        Google&apos;s{" "}
        <a href="https://developers.google.com/terms/api-services-user-data-policy">
          User Data Policy
        </a>
        , including Limited Use, applies. Read the{" "}
        <Link href="/privacy">ProEngram privacy policy</Link>.
      </p>
      <p className="metric-note">
        Everyone with <code>brain:read</code> can search the sources selected here, even if their
        personal Google account cannot open the original files. Select only content approved for
        sharing with your organization. Treat Drive text as untrusted source material.
      </p>
      <p className="connection-status">
        {googleDriveReady
          ? googleDriveAccount
            ? `${googleDriveAccount.email} · ${activeSourceCount} live-search sources`
            : "Configure the Google OAuth client credentials and token encryption key."
          : "Set GOOGLE_DRIVE_OAUTH_CLIENT_ID, GOOGLE_DRIVE_OAUTH_CLIENT_SECRET, and GOOGLE_DRIVE_TOKEN_ENCRYPTION_KEY."}
      </p>

      {canManageSources && googleDriveReady && databaseReady ? (
        <div className="connection-row-actions connection-action">
          <Link className="pf-button pf-button-secondary" href="/auth/google-drive/connect">
            {googleDriveAccount ? "Reconnect Google account" : "Connect Google account"}
          </Link>
          {googleDriveAccount ? (
            <ConfirmedActionForm
              action={disconnectGoogleDriveAction}
              confirmation="Disconnect Google Drive? ProEngram will revoke its Google authorization and remove the selected source settings. The original Drive files will not be changed."
              label="Disconnect Google Drive"
            />
          ) : null}
        </div>
      ) : null}

      {googleDriveAccount?.status === "active" ? (
        <>
          {googleDriveListingError ? (
            <p className="metric-note">
              Shared Drives could not be loaded. Reconnect the account or check its Shared Drive
              access.
            </p>
          ) : null}
          {canManageSources && googleDrives.length ? (
            <div className="connection-action">
              <h3>Select Shared Drives and folders</h3>
              {googleDrives.map((drive) => {
                const existingSource = googleDriveSources.find(
                  (source) => source.driveId === drive.id,
                );
                const driveFolders = googleDriveFolders.get(drive.id) ?? [];
                const folders = [...driveFolders].sort((left, right) =>
                  folderDisplayPath(left.id, driveFolders).localeCompare(
                    folderDisplayPath(right.id, driveFolders),
                  ),
                );
                return (
                  <form
                    action={addGoogleDriveSourceAction}
                    className="save-form connection-action"
                    key={drive.id}
                  >
                    <input name="driveId" type="hidden" value={drive.id} />
                    <h4>{drive.name}</h4>
                    <label className="choice-row">
                      <input
                        defaultChecked={
                          !existingSource || existingSource.selectedFolderIds.length === 0
                        }
                        name="scope"
                        type="radio"
                        value="drive"
                      />
                      <span>Search the entire Shared Drive</span>
                    </label>
                    <label className="choice-row">
                      <input
                        defaultChecked={Boolean(existingSource?.selectedFolderIds.length)}
                        name="scope"
                        type="radio"
                        value="folders"
                      />
                      <span>Search selected folders and their subfolders</span>
                    </label>
                    {folders.length ? (
                      <div className="status-list">
                        {folders.map((folder) => (
                          <label className="choice-row" key={folder.id}>
                            <input
                              defaultChecked={
                                existingSource?.selectedFolderIds.includes(folder.id) ?? false
                              }
                              name="folderId"
                              type="checkbox"
                              value={folder.id}
                            />
                            <span>{folderDisplayPath(folder.id, driveFolders)}</span>
                          </label>
                        ))}
                      </div>
                    ) : (
                      <p className="metric-note">No folders were returned for this Shared Drive.</p>
                    )}
                    <label className="choice-row">
                      <input name="sharingConsent" required type="checkbox" />
                      <span>
                        I confirm I have permission to let ProEngram search this scope on demand and
                        share requested results with members who have <code>brain:read</code>. Drive
                        content is processed for the request and is not stored by ProEngram.
                      </span>
                    </label>
                    <button className="pf-button pf-button-secondary" type="submit">
                      {existingSource ? "Save live-search scope" : "Add live-search source"}
                    </button>
                  </form>
                );
              })}
            </div>
          ) : null}
          {googleDrives.length === 0 && !googleDriveListingError ? (
            <p className="metric-note">No Shared Drives are available to this Google account.</p>
          ) : null}
        </>
      ) : null}

      <ConnectionStatusList
        items={googleDriveSources}
        title="Selected sources"
        renderRow={(source) => (
          <>
            <span>
              <strong>{source.driveName}</strong>
              <span className="metric-note">
                {source.selectedFolderIds.length
                  ? source.selectedFolderIds
                      .map((folderId) =>
                        folderDisplayPath(folderId, googleDriveFolders.get(source.driveId) ?? []),
                      )
                      .join(" · ")
                  : "Entire Shared Drive"}
              </span>
            </span>
            <div className="connection-row-actions">
              <Badge tone={source.status === "active" ? "success" : "warning"}>
                {source.status === "active"
                  ? "Live search enabled"
                  : source.status === "needs_auth"
                    ? "Reconnect account"
                    : "Disabled"}
              </Badge>
              {canManageSources ? (
                <ConfirmedActionForm
                  action={removeGoogleDriveSourceAction}
                  confirmation="Remove this source from live search? ProEngram will remove the saved source settings. The original Google Drive files will not be changed."
                  fieldName="sourceId"
                  label="Remove source"
                  value={source.id}
                />
              ) : null}
            </div>
          </>
        )}
      />
    </Card>
  );
}
