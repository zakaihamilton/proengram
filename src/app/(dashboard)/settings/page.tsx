import Link from "next/link";
import { Badge, Card, PageHeader } from "panel-frame-ui";
import { requireDashboardIdentity } from "@/lib/auth/session";
import { loadSettingsOverviewData } from "./load-settings-data";

type ConnectionEntry = {
  slug: string;
  title: string;
  description: string;
  detail: string;
  status: string;
  tone: "success" | "warning" | "accent";
};

function plural(count: number, singular: string, pluralLabel = `${singular}s`): string {
  return `${count} ${count === 1 ? singular : pluralLabel}`;
}

export default async function SettingsPage() {
  const identity = await requireDashboardIdentity("brain:read");
  const data = await loadSettingsOverviewData(identity);

  const activeGitHubAccounts = data.githubAccounts.filter((account) => account.status === "active");
  const activeGitHubRepositories = data.githubSources.filter(
    (source) => source.status === "active",
  );
  const activeGoogleDriveSources = data.googleDriveSources.filter(
    (source) => source.status === "active",
  );

  const connections: ConnectionEntry[] = [
    {
      slug: "github",
      title: "GitHub",
      description: "Connect accounts and choose repositories to index.",
      detail: !data.databaseReady
        ? "Configure the Nanogres runtime connection before connecting GitHub."
        : data.githubAccounts.length
          ? `${plural(activeGitHubAccounts.length, "active account")} · ${plural(activeGitHubRepositories.length, "repository")}`
          : data.githubOAuthReady
            ? "No GitHub accounts connected"
            : "OAuth settings need configuration",
      status:
        !data.githubOAuthReady || !data.databaseReady
          ? "Needs setup"
          : activeGitHubAccounts.length
            ? "Connected"
            : data.githubAccounts.length
              ? "Reconnect needed"
              : "Not connected",
      tone:
        !data.githubOAuthReady || !data.databaseReady
          ? "warning"
          : activeGitHubAccounts.length
            ? "success"
            : "warning",
    },
    {
      slug: "google-drive",
      title: "Google Drive",
      description: "Connect an admin account and select Shared Drives or folders.",
      detail: !data.databaseReady
        ? "Configure the Nanogres runtime connection before connecting Google Drive."
        : data.googleDriveAccount
          ? `${data.googleDriveAccount.email} · ${plural(activeGoogleDriveSources.length, "active Shared Drive")}`
          : data.googleDriveReady
            ? "No Google account connected"
            : "OAuth settings need configuration",
      status:
        !data.googleDriveReady || !data.databaseReady
          ? "Needs setup"
          : data.googleDriveAccount?.status === "active"
            ? "Connected"
            : data.googleDriveAccount
              ? "Reconnect needed"
              : "Not connected",
      tone:
        !data.googleDriveReady || !data.databaseReady
          ? "warning"
          : data.googleDriveAccount?.status === "active"
            ? "success"
            : "warning",
    },
    {
      slug: "perminister-dashboard",
      title: "Perminister dashboard",
      description: "Dashboard sign-in and organization permissions.",
      detail: "OIDC client configuration is managed in the deployment environment.",
      status: data.dashboardAuthReady ? "Configured" : "Needs setup",
      tone: data.dashboardAuthReady ? "success" : "warning",
    },
    {
      slug: "perminister-mcp",
      title: "Perminister MCP client",
      description: "Validates assistant user tokens and organization grants.",
      detail: "Resource client credentials are managed in the deployment environment.",
      status: data.mcpAuthReady ? "Configured" : "Needs setup",
      tone: data.mcpAuthReady ? "success" : "warning",
    },
    {
      slug: "nanogres",
      title: "Nanogres PostgreSQL",
      description: "Shared workspace storage through short-lived workload certificates.",
      detail: data.databaseReady
        ? "Workload identity is configured."
        : "Nanogres settings need configuration.",
      status: data.databaseReady ? "Configured" : "Needs setup",
      tone: data.databaseReady ? "success" : "warning",
    },
    {
      slug: "sentry8",
      title: "Sentry8 policy snapshots",
      description: "Review policy snapshots in the company policy library.",
      detail: "A supported identity-safe adapter is required for live policy sync and enforcement.",
      status: "Adapter required",
      tone: "warning",
    },
    {
      slug: "assistant-mcp",
      title: "Assistant MCP endpoint",
      description: "Connect ChatGPT, Claude, or another remote MCP client.",
      detail: data.mcpAuthReady
        ? "The resource client is configured."
        : "The resource client needs setup.",
      status: data.mcpAuthReady ? "Available" : "Needs setup",
      tone: data.mcpAuthReady ? "accent" : "warning",
    },
  ];

  return (
    <main className="page-content">
      <PageHeader
        eyebrow="WORKSPACE CONFIGURATION"
        title="Settings"
        description="Review connections for this organization and open one to manage its setup."
      />

      <div className="connection-grid settings-connection-grid">
        {connections.map((connection) => (
          <Card className="connection-card settings-connection-card" key={connection.slug}>
            <div className="settings-connection-heading">
              <h2>
                <Link href={`/settings/connections/${connection.slug}`}>{connection.title}</Link>
              </h2>
              <Badge tone={connection.tone}>{connection.status}</Badge>
            </div>
            <p>{connection.description}</p>
            <p className="settings-connection-detail">{connection.detail}</p>
            <Link
              aria-label={`Manage ${connection.title} connection`}
              className="text-link"
              href={`/settings/connections/${connection.slug}`}
            >
              Manage connection →
            </Link>
          </Card>
        ))}
      </div>
    </main>
  );
}
