import "server-only";

const DRIVE_API_ROOT = "https://www.googleapis.com/drive/v3";

export class GoogleDriveApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "GoogleDriveApiError";
  }
}

export type GoogleDriveSummary = {
  id: string;
  name: string;
};

export type GoogleDriveFolder = GoogleDriveSummary & {
  parents: string[];
};

export type GoogleDriveFile = {
  id: string;
  name: string;
  mimeType: string;
  modifiedTime: string | null;
  webViewLink: string | null;
  parents: string[];
  driveId: string | null;
};

type GoogleDriveApiFile = {
  id?: string;
  name?: string;
  mimeType?: string;
  modifiedTime?: string;
  webViewLink?: string;
  parents?: string[];
  driveId?: string;
};

function mapFile(file: GoogleDriveApiFile): GoogleDriveFile | null {
  if (!file.id || !file.name || !file.mimeType) return null;
  return {
    id: file.id,
    name: file.name,
    mimeType: file.mimeType,
    modifiedTime: file.modifiedTime ?? null,
    webViewLink: file.webViewLink ?? null,
    parents: Array.isArray(file.parents)
      ? file.parents.filter((parent): parent is string => typeof parent === "string")
      : [],
    driveId: file.driveId ?? null,
  };
}

async function apiRequest<T>(accessToken: string, url: URL): Promise<T> {
  const response = await fetch(url, {
    cache: "no-store",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      Accept: "application/json",
    },
  });
  if (!response.ok) {
    if (response.status === 429 || response.status >= 500) {
      throw new GoogleDriveApiError("Google Drive is temporarily unavailable.", response.status);
    }
    throw new GoogleDriveApiError(
      "Google Drive denied or could not complete the request.",
      response.status,
    );
  }
  const body = (await response.json().catch(() => null)) as T | null;
  if (body === null) throw new GoogleDriveApiError("Google Drive returned an empty response.", 502);
  return body;
}

function driveUrl(path: string): URL {
  return new URL(`${DRIVE_API_ROOT}${path}`);
}

const FILE_FIELDS = "id,name,mimeType,modifiedTime,webViewLink,parents,driveId";

async function listDriveFilePages<T>(
  accessToken: string,
  driveId: string,
  query: string,
  map: (file: GoogleDriveApiFile) => T | null,
): Promise<T[]> {
  const files: T[] = [];
  let pageToken: string | undefined;
  do {
    const url = driveUrl("/files");
    url.searchParams.set("corpora", "drive");
    url.searchParams.set("driveId", driveId);
    url.searchParams.set("includeItemsFromAllDrives", "true");
    url.searchParams.set("supportsAllDrives", "true");
    url.searchParams.set("q", query);
    url.searchParams.set("pageSize", "1000");
    url.searchParams.set("fields", `nextPageToken,files(${FILE_FIELDS})`);
    if (pageToken) url.searchParams.set("pageToken", pageToken);
    const result = await apiRequest<{
      nextPageToken?: string;
      files?: GoogleDriveApiFile[];
    }>(accessToken, url);
    for (const raw of result.files ?? []) {
      const item = map(raw);
      if (item) files.push(item);
    }
    pageToken = result.nextPageToken;
  } while (pageToken);
  return files;
}

export async function listGoogleSharedDrives(accessToken: string): Promise<GoogleDriveSummary[]> {
  const drives: GoogleDriveSummary[] = [];
  let pageToken: string | undefined;
  do {
    const url = driveUrl("/drives");
    url.searchParams.set("pageSize", "100");
    url.searchParams.set("fields", "nextPageToken,drives(id,name)");
    if (pageToken) url.searchParams.set("pageToken", pageToken);
    const result = await apiRequest<{
      nextPageToken?: string;
      drives?: Array<{ id?: string; name?: string }>;
    }>(accessToken, url);
    for (const drive of result.drives ?? []) {
      if (drive.id && drive.name) drives.push({ id: drive.id, name: drive.name });
    }
    pageToken = result.nextPageToken;
  } while (pageToken);
  return drives;
}

export async function listGoogleDriveFolders(
  accessToken: string,
  driveId: string,
): Promise<GoogleDriveFolder[]> {
  return listDriveFilePages(
    accessToken,
    driveId,
    "mimeType = 'application/vnd.google-apps.folder' and trashed = false",
    (raw) => {
      const file = mapFile(raw);
      return file ? { id: file.id, name: file.name, parents: file.parents } : null;
    },
  );
}

export async function getGoogleDriveFile(
  accessToken: string,
  fileId: string,
): Promise<GoogleDriveFile | null> {
  const url = driveUrl(`/files/${encodeURIComponent(fileId)}`);
  url.searchParams.set("supportsAllDrives", "true");
  url.searchParams.set("fields", FILE_FIELDS);
  return mapFile(await apiRequest<GoogleDriveApiFile>(accessToken, url));
}
