import "server-only";

import { getGoogleDriveAccessToken } from "./accounts";
import { getGoogleDriveFile, type GoogleDriveFile } from "./drive-api";
import { callGoogleDriveMcpTool } from "./mcp-client";
import { getGoogleDriveSource, listGoogleDriveSources, type GoogleDriveSource } from "./sources";

const DRIVE_REFERENCE_PREFIX = "gdrive:";
const DRIVE_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f-]{27}$/i;

export type GoogleDriveDocumentReference = {
  sourceId: string;
  fileId: string;
};

export type GoogleDriveLiveSearchResult = {
  id: string;
  sourceId: string;
  kind: "google_drive_document";
  title: string;
  excerpt: string;
  sourceUrl: string | null;
  sourceModifiedAt: string | null;
  updatedAt: string;
  sourceName: string;
};

type GoogleMcpSearchFile = {
  id?: string;
  title?: string;
  mimeType?: string;
  modifiedTime?: string | { seconds?: string; nanos?: number };
  contentSnippet?: string;
  viewUrl?: string;
  sharedDriveId?: string;
  parentId?: string;
};

type GoogleMcpSearchResponse = {
  files?: GoogleMcpSearchFile[];
  nextPageToken?: string;
};

type GoogleMcpReadResponse = {
  title?: string;
  fileContent?: string;
  viewUrl?: string;
  textFormattingNotSupported?: boolean;
};

type GoogleMcpRevision = {
  id?: string;
  mimeType?: string;
  modifiedTime?: string;
  lastModifyingUserName?: string;
  pinned?: boolean;
  canDownload?: boolean;
};

function escapeQueryValue(value: string): string {
  return value.replaceAll("\\", "\\\\").replaceAll("'", "\\'");
}

function isoTimestamp(value: GoogleMcpSearchFile["modifiedTime"]): string | null {
  if (typeof value === "string") {
    const timestamp = new Date(value);
    return Number.isNaN(timestamp.getTime()) ? null : timestamp.toISOString();
  }
  if (value && typeof value === "object" && typeof value.seconds === "string") {
    const seconds = Number(value.seconds);
    const nanos = Number(value.nanos ?? 0);
    if (!Number.isFinite(seconds) || !Number.isFinite(nanos)) return null;
    return new Date(seconds * 1000 + nanos / 1_000_000).toISOString();
  }
  return null;
}

export function createGoogleDriveDocumentReference(sourceId: string, fileId: string): string {
  return `${DRIVE_REFERENCE_PREFIX}${sourceId}:${Buffer.from(fileId).toString("base64url")}`;
}

export function parseGoogleDriveDocumentReference(
  value: string,
): GoogleDriveDocumentReference | null {
  if (!value.startsWith(DRIVE_REFERENCE_PREFIX)) return null;
  const [sourceId, encodedFileId, extra] = value.slice(DRIVE_REFERENCE_PREFIX.length).split(":");
  if (!sourceId || !DRIVE_ID_PATTERN.test(sourceId) || !encodedFileId || extra) return null;
  try {
    const fileId = Buffer.from(encodedFileId, "base64url").toString();
    if (!fileId || Buffer.from(fileId).toString("base64url") !== encodedFileId) return null;
    return { sourceId, fileId };
  } catch {
    return null;
  }
}

function sourceQuery(
  source: GoogleDriveSource,
  input: {
    query: string;
    dateFrom?: string;
    dateTo?: string;
  },
): string {
  const folders = source.selectedFolderIds.length ? source.selectedFolderIds : [source.driveId];
  const folderScope = folders.map((id) => `'${escapeQueryValue(id)}' in ancestors`).join(" or ");
  const clauses = [
    `(${folderScope})`,
    `fullText contains '${escapeQueryValue(input.query.trim())}'`,
    "trashed = false",
  ];
  if (input.dateFrom) clauses.push(`modifiedTime >= '${input.dateFrom}T00:00:00Z'`);
  if (input.dateTo) {
    const end = new Date(`${input.dateTo}T00:00:00Z`);
    end.setUTCDate(end.getUTCDate() + 1);
    clauses.push(`modifiedTime < '${end.toISOString()}'`);
  }
  return clauses.join(" and ");
}

export async function searchGoogleDriveDocuments(input: {
  organizationId: string;
  query: string;
  limit: number;
  sourceId?: string;
  dateFrom?: string;
  dateTo?: string;
  sortBy?: "relevance" | "newest" | "oldest";
  projectName?: string;
  ownerSubjectId?: string;
  syncStatus?: string;
}): Promise<GoogleDriveLiveSearchResult[]> {
  if (!input.query.trim() || input.projectName || input.ownerSubjectId || input.syncStatus) {
    return [];
  }
  if (input.dateFrom && input.dateTo && input.dateFrom > input.dateTo) {
    throw new Error("The start date must be on or before the end date.");
  }

  const sources = (await listGoogleDriveSources(input.organizationId)).filter(
    (source) => source.status === "active" && (!input.sourceId || source.id === input.sourceId),
  );
  if (sources.length === 0) return [];

  const accessToken = await getGoogleDriveAccessToken(input.organizationId);
  const pageSize = Math.min(Math.max(input.limit, 1), 100);
  const responses = await Promise.all(
    sources.map(async (source) => {
      const result = await callGoogleDriveMcpTool<GoogleMcpSearchResponse>(
        accessToken,
        "search_files",
        {
          query: sourceQuery(source, input),
          pageSize,
          snippetVerbosity: "BRIEF",
          orderBy:
            input.sortBy === "oldest"
              ? "modifiedTime asc"
              : input.sortBy === "newest"
                ? "modifiedTime desc"
                : undefined,
        },
      );
      return { source, files: result.files ?? [] };
    }),
  );

  const unique = new Map<string, GoogleDriveLiveSearchResult>();
  for (const { source, files } of responses) {
    for (const file of files) {
      if (!file.id || !file.title || file.mimeType === "application/vnd.google-apps.folder")
        continue;
      if (file.sharedDriveId && file.sharedDriveId !== source.driveId) continue;
      const modifiedAt = isoTimestamp(file.modifiedTime);
      if (input.dateFrom && (!modifiedAt || modifiedAt.slice(0, 10) < input.dateFrom)) continue;
      if (input.dateTo && (!modifiedAt || modifiedAt.slice(0, 10) > input.dateTo)) continue;
      unique.set(file.id, {
        id: createGoogleDriveDocumentReference(source.id, file.id),
        sourceId: source.id,
        kind: "google_drive_document",
        title: file.title,
        excerpt: file.contentSnippet?.slice(0, 1800) ?? "",
        sourceUrl: file.viewUrl ?? null,
        sourceModifiedAt: modifiedAt,
        updatedAt: modifiedAt ?? new Date().toISOString(),
        sourceName: source.driveName,
      });
    }
  }

  const results = [...unique.values()];
  if (input.sortBy === "newest" || input.sortBy === "oldest") {
    results.sort((left, right) => {
      const difference =
        new Date(left.sourceModifiedAt ?? left.updatedAt).getTime() -
        new Date(right.sourceModifiedAt ?? right.updatedAt).getTime();
      return input.sortBy === "newest" ? -difference : difference;
    });
  }
  return results.slice(0, input.limit);
}

async function getScopedFile(
  organizationId: string,
  sourceId: string,
  fileId: string,
): Promise<{ source: GoogleDriveSource; accessToken: string; file: GoogleDriveFile } | null> {
  const source = await getGoogleDriveSource(organizationId, sourceId);
  if (!source) return null;
  const accessToken = await getGoogleDriveAccessToken(organizationId);
  const initialFile = await getGoogleDriveFile(accessToken, fileId).catch(() => null);
  if (!initialFile || initialFile.driveId !== source.driveId) return null;
  let file: GoogleDriveFile = initialFile;
  if (source.selectedFolderIds.length === 0) return { source, accessToken, file };

  const selectedFolderIds = new Set(source.selectedFolderIds);
  const visited = new Set<string>();
  for (let depth = 0; depth < 50; depth += 1) {
    if (selectedFolderIds.has(file.id)) return { source, accessToken, file };
    const parentId: string | undefined = file.parents[0];
    if (!parentId || parentId === source.driveId || visited.has(parentId)) return null;
    visited.add(parentId);
    const parentFile: GoogleDriveFile | null = await getGoogleDriveFile(
      accessToken,
      parentId,
    ).catch(() => null);
    if (!parentFile || parentFile.driveId !== source.driveId) return null;
    file = parentFile;
  }
  return null;
}

export async function readGoogleDriveDocument(input: {
  organizationId: string;
  sourceId: string;
  fileId: string;
}): Promise<{
  id: string;
  sourceId: string;
  title: string;
  content: string;
  sourceUrl: string | null;
  sourceModifiedAt: string | null;
  mimeType: string;
} | null> {
  const scoped = await getScopedFile(input.organizationId, input.sourceId, input.fileId);
  if (!scoped) return null;
  const result = await callGoogleDriveMcpTool<GoogleMcpReadResponse>(
    scoped.accessToken,
    "read_file_content",
    { fileId: input.fileId, includeComments: false },
  );
  if (result.textFormattingNotSupported || typeof result.fileContent !== "string") {
    throw new Error("Google Drive could not provide text for this file.");
  }
  return {
    id: createGoogleDriveDocumentReference(input.sourceId, input.fileId),
    sourceId: input.sourceId,
    title: result.title || scoped.file.name,
    content: result.fileContent,
    sourceUrl: result.viewUrl || scoped.file.webViewLink,
    sourceModifiedAt: scoped.file.modifiedTime,
    mimeType: scoped.file.mimeType,
  };
}

export async function listGoogleDriveDocumentRevisions(input: {
  organizationId: string;
  sourceId: string;
  fileId: string;
}): Promise<
  Array<{
    id: string;
    mimeType: string | null;
    modifiedTime: string | null;
    lastModifyingUserName: string | null;
    pinned: boolean;
    canDownload: boolean;
  }>
> {
  const scoped = await getScopedFile(input.organizationId, input.sourceId, input.fileId);
  if (!scoped) return [];
  const result = await callGoogleDriveMcpTool<{ revisions?: GoogleMcpRevision[] }>(
    scoped.accessToken,
    "list_file_revisions",
    { fileId: input.fileId },
  );
  return (result.revisions ?? []).flatMap((revision) =>
    revision.id
      ? [
          {
            id: revision.id,
            mimeType: revision.mimeType ?? null,
            modifiedTime: revision.modifiedTime ?? null,
            lastModifyingUserName: revision.lastModifyingUserName ?? null,
            pinned: revision.pinned === true,
            canDownload: revision.canDownload === true,
          },
        ]
      : [],
  );
}
