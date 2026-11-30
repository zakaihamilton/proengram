# ProEngram

ProEngram is a company knowledge dashboard and remote MCP server. Each employee connects from their own ChatGPT or Claude account through Perminister OAuth. ProEngram stores shared saved answers and indexed GitHub knowledge in Nanogres-managed PostgreSQL, while GitHub Markdown remains the canonical editable source. Google Drive files are searched and read live through Google's hosted Drive MCP server; ProEngram does not keep local copies of their contents.

## Architecture

- **Identity and authorization:** Perminister handles dashboard sign-in and supplies each user's ProEngram organizations. The dashboard remembers the active organization, and every protected action checks its current Perminister grant. MCP tools accept an organization ID when the user has more than one.
- **Shared knowledge:** GitHub Markdown is synced into a hybrid full-text and local-vector index in Nanogres PostgreSQL for each organization. Admin-selected Google Shared Drives are searched live through Google's Drive MCP server. ProEngram stores encrypted Google OAuth tokens and selected drive/folder metadata, but no Drive file contents, snippets, embeddings, or revision text. Saved answers, explicit decision/project memories, policy snapshots, revision history, and feedback are scoped to the same organization.
- **Knowledge workflow:** Employees can submit confirmed captures and edit suggestions to an organization review queue. Approved revisions are searchable and versioned; explicit saves still publish immediately. ProEngram stores the submitted item, not a conversation transcript.
- **Reviewable edits:** `propose_markdown_change` creates a GitHub pull request under `docs/`; it never merges automatically.
- **Policies:** ProEngram stores reviewed Sentry8 policy snapshots. Direct ProEngram MCP calls are not currently evaluated by Sentry8. See [`docs/sentry8-integration.md`](docs/sentry8-integration.md).
- **Dashboard:** The company dashboard uses Panel Frame UI. `/ui-preview` is a development-only gallery built with UI Preview Kit and synthetic content.

## Local setup

1. Install Node.js 24.22.1 or newer in the 24.x line, plus pnpm 12.18 or newer.
2. Copy `.env.example` to `.env.local` and fill in the settings below.
3. Create a dedicated ProEngram database and least-privilege runtime and migration roles in Nanogres. Configure the Nanogres organization, database, and role names; grant this Vercel project's exact development OIDC identity. `vercel env pull .env.local` supplies a short-lived local OIDC token.
4. Install dependencies with `pnpm install`, apply the schema with `pnpm db:migrate`, then run `pnpm dev`. The migration command reads `.env.local` automatically.
5. Open `http://localhost:3000`. Use `/ui-preview` for the synthetic component gallery.

## Perminister setup

Create a separate dashboard and MCP client pair for each environment. The MCP client is bound to one canonical resource URI, so do not reuse its credentials between local development and production.

| Environment | Dashboard origin and callback | MCP resource URI |
| --- | --- | --- |
| Local | `http://localhost:3000` and `http://localhost:3000/auth/perminister/callback` | `http://localhost:3000/mcp` |
| Production | `https://proengram.vercel.app` and `https://proengram.vercel.app/auth/perminister/callback` | `https://proengram.vercel.app/mcp` |

For each dashboard client, enable `openid`, `profile`, `email`, and `perminister_api`. For each MCP client, register only that environment's resource URI and the scopes `brain:read`, `brain:feedback`, `policy:read`, `result:save`, and `knowledge:propose`. Keep registration invite-only. Remote assistant clients register separately with Perminister through OAuth discovery. The role catalog grants `knowledge:approve` to readers, contributors, and managers so any organization member can review suggestions, including their own.

Copy `.env.example` to `.env.local` and enter the local client IDs and secrets there. In Vercel, set the matching production values in the `proengram` project's Production environment. Set `PROENGRAM_ORIGIN` and `PERMINISTER_MCP_RESOURCE_URI` to the corresponding row above. Set `PERMINISTER_ISSUER` to the issuer returned by Perminister metadata. Keep client secrets server-only, and set `PROENGRAM_COOKIE_SECRET` to a dedicated random value of at least 32 characters in each environment. Production origins and the MCP resource URI must use HTTPS. There is no deployment-wide Perminister organization setting; users choose from the organizations where they have ProEngram access.

The MCP endpoint is `/mcp`. Protected Resource Metadata is published at the RFC 9728 path for that exact resource URL (for example, `/.well-known/oauth-protected-resource/mcp`). ChatGPT and Claude discover Perminister there and obtain a separate user token for the ProEngram resource.

The dashboard stores its active organization in a browser cookie. MCP calls are stateless and do not use that cookie: call `list_organizations`, then pass the chosen `organizationId` to `search_knowledge`, `get_document`, `get_document_history`, `list_project_history`, `get_policy`, `save_result`, `save_memory`, `suggest_knowledge_capture`, `submit_knowledge_feedback`, `list_github_sources`, and `propose_markdown_change` when the account has multiple organizations. The ID may be omitted when the account has exactly one. Perminister checks the current grant for the selected organization and action. `search_knowledge` accepts type, source, project, owner, date, revision-history, source-sync-status, and sort filters. `suggest_knowledge_capture` requires employee confirmation and creates a pending suggestion; it does not publish immediately. `save_result` and `save_memory` continue to publish explicit saves immediately. ProEngram does not run background AI extraction or retain full transcripts.

## GitHub setup

Create a GitHub OAuth App with this callback URL for each environment:

| Environment | GitHub OAuth App callback |
| --- | --- |
| Local | `http://localhost:3000/auth/github/callback` |
| Production | `https://proengram.vercel.app/auth/github/callback` |

Configure `GITHUB_OAUTH_CLIENT_ID`, `GITHUB_OAUTH_CLIENT_SECRET`, and `GITHUB_TOKEN_ENCRYPTION_KEY` in each environment. The encryption key must be 32 random bytes encoded as hex or base64; keep it separate per environment and retain it while encrypted tokens exist. ProEngram encrypts user access and refresh tokens in Nanogres and refreshes them server-side. GitHub OAuth asks each administrator to authorize `repo` access and expiring tokens; it does not require GitHub App installation or pre-registration of repositories. GitHub's `repo` scope grants the app read/write access to all public and private repositories the authorizing user can access. Admins then choose which of those repositories ProEngram will connect and index.

An organization admin connects one or more GitHub user accounts in that organization's Settings page, then chooses from repositories dynamically discovered for those accounts. Accounts and repositories are scoped to the ProEngram organization; admins can remove either at any time. ProEngram checks repository access before saving. Adding a repository queues its initial sync and creates a signed GitHub push webhook automatically. A 15-minute worker recovers queued and failed jobs, and a daily reconciliation checks every connected repository and repairs missing hooks. Admins can still click **Sync** for an immediate refresh. Configure `CRON_SECRET` in Vercel Production so scheduled routes accept only Vercel Schedule requests. Sync is capped at 500 Markdown files and 20 MB total; individual files above 300 KB are skipped. `propose_markdown_change` creates reviewable pull requests under `docs/` in the selected repository and never merges them automatically.

For an existing deployment, migration 003 carries any repository already stored in `github_repository_settings` into the new source table as needing authorization. An admin reconnects a GitHub account and selects the repository in Settings before it can sync again.

## Google Drive setup

Create a Google OAuth client for each environment and register this callback URL. In Google Cloud, enable the Google Drive API and the Google Drive MCP API. Configure the OAuth client for use with an AI-powered agent as required by Google's [Drive MCP setup guide](https://developers.google.com/workspace/drive/api/guides/configure-mcp-server). Google MCP is a hosted service; ProEngram calls `https://drivemcp.googleapis.com/mcp/v1self` with the connected user's OAuth token for live search, file reads, and revision metadata. The Drive MCP server does not replace the OAuth client: its client ID and secret still belong in the ProEngram deployment. See Google's [Drive MCP tool reference](https://developers.google.com/workspace/drive/api/reference/mcp) for supported operations.

| Environment | Google OAuth callback |
| --- | --- |
| Local | `http://localhost:3000/auth/google-drive/callback` |
| Production | `https://proengram.vercel.app/auth/google-drive/callback` |

Set `GOOGLE_DRIVE_OAUTH_CLIENT_ID`, `GOOGLE_DRIVE_OAUTH_CLIENT_SECRET`, and `GOOGLE_DRIVE_TOKEN_ENCRYPTION_KEY` for each environment. Use a separate 32-byte hex or base64 encryption key per environment and retain it while encrypted Drive tokens exist. The OAuth client requests `drive.readonly` plus identity scopes so administrators can select Shared Drives and folders. Google classifies `drive.readonly` as a restricted scope. External/public production use requires scope verification and may require a Google-approved security assessment; Google documents an exception for apps used only within the developer's own organization. Confirm which requirements apply to your deployment with Google. Google may also require OAuth consent-screen configuration and verification for the deployed domains and scopes.

An organization administrator connects one Google account and chooses one or more Shared Drives or folders in Settings. Selecting a folder includes its subfolders. ProEngram asks Google's Drive MCP server to search within those selected scopes when a user makes a request, then reads a requested file live from Google when needed. It does not synchronize Drive contents, store snippets, create Drive embeddings, or retain revision content. Search results reflect Google's current file state. Google Drive remains the source of truth for revision history; ProEngram can request revision metadata live but does not store historical file contents. **All members with `brain:read` can search the selected scopes and receive requested results**, even if their Google accounts cannot open the original files; connected assistants can receive matching excerpts or requested file content. Select only content approved for company sharing. Drive content is processed for the request and screened with Model Armor before it is returned to an assistant.

Removing a source deletes that source's saved scope metadata. Disconnecting the account deletes all selected source metadata and its encrypted authorization, then revokes the Google authorization when possible. Any content left by an older Drive sync is purged from the active database during source changes, reconnect, or disconnect. Originals in Google Drive are unchanged. The Privacy page contains the Google Workspace Limited Use statement and explains these data flows.

### Assistant content screening

Before Google Drive text is returned by MCP, ProEngram checks it with a regional Google Cloud Model Armor template. The template must have prompt-injection and jailbreak detection enabled, and must use `INSPECT_AND_BLOCK`. Configure multi-language detection and text screening. Keep `log_sanitize_operations` disabled: enabling it can put full prompt content into Cloud Logging. Model Armor documents that standard processing is stateless and content is discarded after analysis unless content logging is explicitly enabled. If screening is unavailable, the check fails, a configured filter matches, or an item exceeds the screening limit, ProEngram fails closed and does not return that Drive content to the assistant.

Configure Workload Identity Federation from the Vercel project to Google Cloud; do not create a service-account key. Enable the Model Armor API, Security Token Service API, IAM API, and IAM Credentials (Service Account Credentials) API. Create a dedicated service account, grant it `roles/modelarmor.user` on the project containing the template, and grant the Vercel workload identity `roles/iam.workloadIdentityUser` on that service account. Restrict the workload identity binding to this Vercel project and its specific `development`, `preview`, or `production` environment. Configure these non-secret Vercel variables for each environment:

| Variable | Value |
| --- | --- |
| `GOOGLE_DRIVE_MODEL_ARMOR_PROJECT_ID` | Google Cloud project ID containing the Model Armor template |
| `GOOGLE_DRIVE_MODEL_ARMOR_PROJECT_NUMBER` | Project number containing the Workload Identity Pool |
| `GOOGLE_DRIVE_MODEL_ARMOR_POOL_ID` | Workload Identity Pool ID |
| `GOOGLE_DRIVE_MODEL_ARMOR_PROVIDER_ID` | OIDC provider ID in that pool |
| `GOOGLE_DRIVE_MODEL_ARMOR_SERVICE_ACCOUNT` | Dedicated service account email to impersonate |
| `GOOGLE_DRIVE_MODEL_ARMOR_LOCATION` | Regional Model Armor location, matching the template |
| `GOOGLE_DRIVE_MODEL_ARMOR_TEMPLATE_ID` | Model Armor template ID |

For the WIF provider, use the issuer configured in Vercel’s OIDC settings, allow the Vercel team audience, and map `google.subject` to `assertion.sub`. Add a service-account binding for each environment subject in the form `owner:<team>:project:<project>:environment:<environment>`. The runtime exchanges Vercel’s request OIDC token through Google STS, impersonates the service account for 15 minutes, then calls the regional `sanitizeUserPrompt` endpoint. The app does not log document text; Google Cloud access tokens exist only in process memory and have a 15-minute lifetime. The settings page reports whether the required variables are present; successful use also depends on the GCP IAM bindings and a valid template. See Google Cloud’s [Model Armor data handling guidance](https://docs.cloud.google.com/model-armor/overview) and Vercel’s [GCP OIDC setup guide](https://vercel.com/docs/oidc/gcp).

Test the template with benign content and known prompt-injection examples before enabling assistant access. For each environment, verify a normal Drive search succeeds, a flagged document is withheld, and a missing or invalid Model Armor setup never returns Drive content. Production use still requires Google OAuth scope verification and any applicable third-party security assessment.

## Database and migrations

ProEngram exchanges Vercel OIDC tokens for 15-minute Nanogres client certificates. Set `NANOGRES_ORGANIZATION_ID`, `NANOGRES_DATABASE`, `NANOGRES_RUNTIME_ROLE`, `NANOGRES_MIGRATION_ROLE`, and `NANOGRES_MIGRATION_OWNER_ROLE` in each environment. This Nanogres organization identifies the shared infrastructure database; ProEngram customer organizations remain isolated by `organization_id` within that database. Migration 006 requires the Postgres `vector` extension; ensure it is available in Nanogres before migrating. Add exact-match issuer, audience, and subject grants for development, preview, and production in Nanogres; keep each environment on its own scoped roles. Runtime connections use transaction pooling. Migrations use session pooling and assume the configured owner role before taking an advisory lock. The app never stores a PostgreSQL password or connection URL. Run `pnpm db:migrate` locally before deploying database-dependent changes when a development Vercel OIDC token is available. Vercel builds never modify the database. The migration runner applies numbered SQL migrations idempotently.

The build and development startup prepare a pinned multilingual ONNX embedding model in `.cache/proengram-embeddings`; `pnpm prepare:embedding-model` can prepare it explicitly. Model weights are downloaded during setup/build, but at runtime the embedding pipeline is local-only and does not send user text to an embedding API. Next.js includes the model files in server function traces. `vercel.json` enables Fluid Compute, and the Vercel project has `VERCEL_SUPPORT_LARGE_FUNCTIONS=1` set for Production and Preview because the embedding model pushes the traced worker bundle beyond the standard function limit.

## Sentry8 policy snapshots

The Policies page accepts a reviewed JSON catalog with `policyRevision` and a `rules` array. Import replaces the active snapshot. The Sentry8 Custom Policy API is a callback/evaluation interface, not a general active-policy export endpoint; live policy synchronization and enforcing direct MCP calls through Sentry8 require a supported identity-preserving adapter.

## Guardrails

Repnix orchestrates repository health checks. Run `pnpm health:audit` to inventory checks, `pnpm health:plan` to review setup recommendations, and `pnpm health` to run the selected checks. Knip checks for unused code, jscpd checks duplication, Biome handles formatting and lint, and the GitHub Actions workflow runs health checks plus a production build on pull requests and pushes to `main`.
