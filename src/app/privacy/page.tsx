import Link from "next/link";
import styles from "../privacy.module.css";

export const metadata = {
  title: "Privacy policy · ProEngram",
  description: "How ProEngram handles company knowledge, saved answers, and account information.",
};

export default function PrivacyPage() {
  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <Link className={styles.brand} href="/login">
          ProEngram
        </Link>
        <Link className={styles.backLink} href="/login">
          Back to sign in
        </Link>
      </header>

      <article className={styles.document} aria-labelledby="privacy-title">
        <p className={styles.kicker}>ProEngram · Privacy</p>
        <h1 id="privacy-title">Privacy policy</h1>
        <p className={styles.intro}>
          ProEngram is operated by Zakai Hamilton. This page explains how information is handled
          when you use the company knowledge dashboard and its connected assistant tools.
        </p>
        <p className={styles.updated}>Last updated November 30, 2026</p>

        <div className={styles.sections}>
          <section>
            <h2>Information the service handles</h2>
            <p>
              Perminister provides the identity, email address, organization membership, and access
              grants used to sign in and authorize actions. ProEngram stores company knowledge
              synced from the configured GitHub repository, including Markdown content and source
              references; saved answers and citations that a user chooses to share; and policy
              snapshots imported by the organization. For Google Drive, ProEngram stores the
              connected account email, encrypted OAuth tokens, selected Shared Drive names and
              identifiers, and selected folder identifiers. File metadata and contents are
              retrieved live and are not persisted.
            </p>
            <p>
              When a user searches or opens a Google Drive result, ProEngram sends the request to
              Google&apos;s hosted Drive MCP server, scoped to the Shared Drives or folders selected
              by an organization administrator. Google returns matching file metadata and, when
              requested, file text for that request. ProEngram does not sync or keep local copies of
              Drive file contents, search snippets, embeddings, or revision text. The connection
              uses read-only Google Drive access and does not search My Drive. Google Drive file
              content is processed transiently to answer the user&apos;s request.
            </p>
            <p>
              The service keeps activity records for actions such as knowledge searches, saved
              answers, source management, and proposed GitHub changes. Google Drive activity may
              identify the actor and action and include aggregate counts or source-selection
              metadata; it does not include Drive file contents. Search terms are used to complete
              the search request. Tool inputs are processed to complete the requested operation.
            </p>
          </section>

          <section>
            <h2>How information is used and shared</h2>
            <p>
              Information is used to search shared knowledge, return company-approved policy
              context, save answers, sync repository documents, search selected Google Drive
              sources live, and propose edits as GitHub pull requests. ProEngram stores indexed
              GitHub document text, revision history, source references, and search chunks and
              vectors in a Nanogres-managed PostgreSQL database. Google Drive file content and
              revision text remain in Google Drive and are requested live when needed.
            </p>
            <p>
              Vercel hosts the dashboard and service endpoints. Perminister handles identity and
              access checks, Google&apos;s hosted Drive MCP server provides live Drive search and
              file access, Nanogres provides the database, and GitHub is used for repository sync
              and pull requests. Google Cloud Model Armor screens Google Drive text for prompt
              injection before ProEngram returns it to a connected assistant. Assistant responses
              containing Drive text are withheld unless screening completes successfully. When a
              user asks a connected assistant such as ChatGPT or Claude to search or read company
              knowledge, ProEngram returns requested excerpts or documents to that assistant
              provider. The provider then processes the result under its own privacy practices and
              account settings.
            </p>
            <p>
              Drive text sent for screening is processed by Google Cloud Model Armor. Google says
              its standard sanitization processing does not retain content, but a Model Armor
              template can be configured to send full content to Cloud Logging. Production templates
              keep sanitize-operation logging disabled. See Google Cloud&apos;s{" "}
              <a href="https://docs.cloud.google.com/model-armor/overview">
                Model Armor data handling guidance
              </a>
              . If screening is not configured or fails, ProEngram does not return Drive content to
              assistants.
            </p>
            <p>
              Access to workspace information is controlled by organization permissions. Selected
              Google Drive sources can be searched by organization members with <code>brain:read</code>
              access, even when their own Google account would not have access to the original file.
              A proposed repository edit is visible to people who can access the corresponding
              GitHub pull request. ProEngram does not use Google Drive data for advertising, sell
              it, or train general-purpose AI models.
            </p>
            <p>
              OAuth tokens are encrypted with an application-managed key. People who operate or
              support ProEngram may access a specific Google Drive file only when the user
              explicitly authorizes that review, for security purposes, or to comply with law.
            </p>
          </section>

          <section>
            <h2>Google Workspace Limited Use</h2>
            <p>
              The use of information received from Google Workspace scopes will adhere to the{" "}
              <a href="https://developers.google.com/terms/api-services-user-data-policy">
                Google User Data Policy
              </a>
              , including the{" "}
              <a href="https://developers.google.com/workspace/workspace-api-user-data-developer-policy">
                Limited Use requirements
              </a>
              . Google Drive data is used only to provide the company knowledge and search features
              described on this site and is not used for advertising or general-purpose model
              training.
            </p>
          </section>

          <section>
            <h2>Cookies and browser storage</h2>
            <p>
              The dashboard uses an HTTP-only session cookie to keep a signed-in session and browser
              local storage to remember your appearance preference. The service also receives
              ordinary connection details when your browser or assistant makes a request.
            </p>
          </section>

          <section>
            <h2>Retention and control</h2>
            <p>
              When an administrator removes a Google Drive source, ProEngram deletes that source&apos;s
              saved scope settings. When they disconnect the account, ProEngram deletes all selected
              source settings and the encrypted authorization, then revokes the Google authorization
              when possible. This does not delete or change files in Google Drive. The current live
              connector does not store file contents. If content created by an older Drive sync
              exists, reconnecting, changing a source, or disconnecting purges it from the active
              database. Provider-managed backups may retain old database data until it expires under
              the provider&apos;s backup policy. If Google rejects a refresh token as expired or
              revoked, ProEngram removes the local connection and selected source settings when it
              processes that failure.
              Minimal connection and source-management activity records may remain for security and
              administration; they do not contain document contents. Members with <code>brain:read</code>
              can use live Drive search from the{" "}
              <Link href="/settings/connections/google-drive">Google Drive connection page</Link>.
            </p>
            <p>
              Other indexed documents, saved answers, policy snapshots, and workspace activity are
              kept to provide the service and its history. ProEngram does not set one fixed deletion
              period for all workspace records. Organization administrators manage connected sources
              and workspace membership; contact the service operator for a request about other
              information stored by ProEngram.
            </p>
          </section>

          <section>
            <h2>Requests and contact</h2>
            <p>
              For a privacy question or request, contact Zakai Hamilton using the contact
              information on the{" "}
              <a href="https://www.perminister.com/privacy">Perminister privacy page</a>. If your
              information comes from a company workspace, your organization administrator can also
              help direct the request.
            </p>
          </section>

          <section>
            <h2>Changes to this policy</h2>
            <p>
              Updates will appear on this page with a revised date as the service or its data
              handling changes.
            </p>
          </section>
        </div>
      </article>
    </main>
  );
}
