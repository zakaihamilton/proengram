import Link from "next/link";
import { Alert, EmptyState, PageHeader, Select } from "panel-frame-ui";
import { BrainItemList } from "@/components/brain-item-list";
import { authorizeAppAction, requireDashboardIdentity } from "@/lib/auth/session";
import {
  type BrainItemKind,
  type BrainSearchFilters,
  listKnowledgeSearchSources,
  searchBrainItems,
} from "@/lib/db/brain";
import { isDatabaseConfigured } from "@/lib/db/pool";
import { searchGoogleDriveDocuments } from "@/lib/google-drive/connections";
import { createKnowledgeSearchEmbedding } from "@/lib/knowledge/search-embedding";

const kinds: Array<{ value: BrainItemKind; label: string }> = [
  { value: "github_markdown", label: "GitHub Markdown" },
  { value: "google_drive_document", label: "Google Drive" },
  { value: "saved_answer", label: "Saved answer" },
  { value: "decision_record", label: "Decision" },
  { value: "project_update", label: "Project update" },
  { value: "sentry8_policy", label: "Sentry8 policy" },
];

function first(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value)?.trim() ?? "";
}

function validDate(value: string): string | undefined {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return undefined;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
    ? value
    : undefined;
}

function parseFilters(params: Record<string, string | string[] | undefined>): BrainSearchFilters {
  const kind = first(params.kind);
  const sourceId = first(params.sourceId);
  const projectName = first(params.projectName);
  const ownerSubjectId = first(params.ownerSubjectId);
  const dateFrom = validDate(first(params.dateFrom));
  const dateTo = validDate(first(params.dateTo));
  const syncStatus = first(params.syncStatus);
  const sortBy = first(params.sortBy);
  const includeHistory = first(params.includeHistory) === "1";
  return {
    kind: kinds.some((entry) => entry.value === kind) ? (kind as BrainItemKind) : undefined,
    sourceId: /^[0-9a-f-]{36}$/i.test(sourceId) ? sourceId : undefined,
    projectName: projectName.slice(0, 160) || undefined,
    ownerSubjectId: ownerSubjectId.slice(0, 200) || undefined,
    dateFrom,
    dateTo,
    includeHistory,
    syncStatus: ["running", "succeeded", "failed"].includes(syncStatus)
      ? (syncStatus as BrainSearchFilters["syncStatus"])
      : undefined,
    sortBy: ["relevance", "newest", "oldest"].includes(sortBy)
      ? (sortBy as BrainSearchFilters["sortBy"])
      : undefined,
  };
}

export default async function KnowledgePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const identity = await requireDashboardIdentity("brain:read");
  const params = await searchParams;
  const query = first(params.q).slice(0, 500);
  const filters = parseFilters(params);
  const canReadPolicies = await authorizeAppAction(identity, "policy:read").catch(() => false);
  let items = [] as Awaited<ReturnType<typeof searchBrainItems>>;
  let sources: Array<{ id: string; label: string }> = [];
  let error = false;
  let driveSearchError = false;
  if (isDatabaseConfigured()) {
    try {
      const searchEmbedding = query ? await createKnowledgeSearchEmbedding(query) : {};
      const [localItems, loadedSources] = await Promise.all([
        filters.kind === "google_drive_document"
          ? Promise.resolve([])
          : searchBrainItems(
              identity.organization.organizationId,
              query,
              30,
              canReadPolicies ? undefined : "sentry8_policy",
              {
                ...filters,
                excludeKinds: ["google_drive_document"],
                ...searchEmbedding,
              },
            ),
        listKnowledgeSearchSources(identity.organization.organizationId),
      ]);
      items = localItems;
      sources = loadedSources;
      if (query && (!filters.kind || filters.kind === "google_drive_document")) {
        try {
          const driveResults = await searchGoogleDriveDocuments({
            organizationId: identity.organization.organizationId,
            query,
            limit: 30,
            sourceId: filters.sourceId,
            dateFrom: filters.dateFrom,
            dateTo: filters.dateTo,
            sortBy: filters.sortBy,
            projectName: filters.projectName,
            ownerSubjectId: filters.ownerSubjectId,
            syncStatus: filters.syncStatus,
          });
          items = [
            ...items,
            ...driveResults.map((result) => ({
              id: result.id,
              sourceId: result.sourceId,
              kind: "google_drive_document" as const,
              title: result.title,
              markdown: result.excerpt,
              sourceUrl: result.sourceUrl,
              sourceRevision: null,
              sourceModifiedAt: result.sourceModifiedAt,
              ownerSubjectId: null,
              updatedAt: result.updatedAt,
              occurredAt: null,
              projectName: null,
              citations: [],
              matchExcerpt: result.excerpt,
              matchLocator: result.sourceName,
              matchVersionId: null,
              matchVersionObservedAt: null,
              matchSourceRevision: null,
              isHistoricalMatch: false,
            })),
          ];
          if (filters.sortBy === "newest" || filters.sortBy === "oldest") {
            items.sort((left, right) => {
              const difference =
                new Date(left.sourceModifiedAt ?? left.updatedAt).getTime() -
                new Date(right.sourceModifiedAt ?? right.updatedAt).getTime();
              return filters.sortBy === "newest" ? -difference : difference;
            });
          }
          items = items.slice(0, 30);
        } catch {
          driveSearchError = true;
        }
      }
    } catch {
      error = true;
    }
  }

  return (
    <main className="page-content">
      <PageHeader
        eyebrow="LIBRARY"
        title="Knowledge"
        description="Search company documents, decisions, project history, saved answers, and policy snapshots. Google Drive is searched live and is not stored in ProEngram."
        actions={
          <Link className="pf-button pf-button-secondary" href="/saved/new">
            Save an answer
          </Link>
        }
      />
      <search>
        <form action="/knowledge" className="knowledge-search-form">
          <label className="sr-only" htmlFor="knowledge-query">
            Search company knowledge
          </label>
          <input
            autoComplete="off"
            defaultValue={query}
            id="knowledge-query"
            name="q"
            placeholder="Search the company brain…"
            type="search"
          />
          <button type="submit">Search</button>
          <div className="search-filters">
            <Select
              defaultValue={filters.kind ?? ""}
              label="Type"
              name="kind"
              options={[
                { value: "", label: "All types" },
                ...kinds
                  .filter((kind) => canReadPolicies || kind.value !== "sentry8_policy")
                  .map((kind) => ({ value: kind.value, label: kind.label })),
              ]}
            />
            <Select
              defaultValue={filters.sourceId ?? ""}
              label="Source"
              name="sourceId"
              options={[
                { value: "", label: "All sources" },
                ...sources.map((source) => ({ value: source.id, label: source.label })),
              ]}
            />
            <label className="pf-field">
              <span className="pf-field-label">Project</span>
              <input
                className="pf-input"
                defaultValue={filters.projectName}
                maxLength={160}
                name="projectName"
              />
            </label>
            <label className="pf-field">
              <span className="pf-field-label">Owner subject ID</span>
              <input
                className="pf-input"
                defaultValue={filters.ownerSubjectId}
                maxLength={200}
                name="ownerSubjectId"
              />
            </label>
            <label className="pf-field">
              <span className="pf-field-label">From</span>
              <input
                className="pf-input"
                defaultValue={filters.dateFrom}
                name="dateFrom"
                type="date"
              />
            </label>
            <label className="pf-field">
              <span className="pf-field-label">To</span>
              <input className="pf-input" defaultValue={filters.dateTo} name="dateTo" type="date" />
            </label>
            <Select
              defaultValue={filters.syncStatus ?? ""}
              label="Latest source sync"
              name="syncStatus"
              options={[
                { value: "", label: "Any status" },
                { value: "running", label: "Running" },
                { value: "succeeded", label: "Succeeded" },
                { value: "failed", label: "Failed" },
              ]}
            />
            <Select
              defaultValue={filters.sortBy ?? "relevance"}
              label="Sort"
              name="sortBy"
              options={[
                { value: "relevance", label: "Relevance" },
                { value: "newest", label: "Newest" },
                { value: "oldest", label: "Oldest" },
              ]}
            />
            <label className="search-history-toggle">
              <input
                defaultChecked={filters.includeHistory}
                name="includeHistory"
                type="checkbox"
                value="1"
              />
              Include historical revisions
            </label>
            <div className="search-filter-actions">
              <button type="submit">Apply filters</button>
              <Link className="text-link" href="/knowledge">
                Clear
              </Link>
            </div>
          </div>
        </form>
      </search>
      {error ? (
        <Alert tone="warning">
          The library could not be read. Check the Nanogres connection and apply the database
          migration.
        </Alert>
      ) : null}
      {driveSearchError ? (
        <Alert tone="warning">
          Google Drive live search could not complete. Other company knowledge results are still
          available.
        </Alert>
      ) : null}
      {!isDatabaseConfigured() ? (
        <EmptyState
          title="Connect the shared library"
          description="Configure this environment's Nanogres workload identity, then apply the initial migration."
          action={
            <Link className="text-link" href="/settings">
              Open settings
            </Link>
          }
        />
      ) : items.length ? (
        <BrainItemList items={items} />
      ) : (
        <EmptyState
          title={
            query || Object.values(filters).some(Boolean)
              ? "No matching knowledge"
              : "No shared items yet"
          }
          description={
            query || Object.values(filters).some(Boolean)
              ? "Try another phrase or broaden the search."
              : "Connect a company source or save a useful answer to start the library."
          }
          action={
            !query ? (
              <Link className="text-link" href="/settings">
                Connect a source
              </Link>
            ) : undefined
          }
        />
      )}
    </main>
  );
}
