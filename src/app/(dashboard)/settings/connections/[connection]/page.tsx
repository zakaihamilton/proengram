import Link from "next/link";
import { notFound } from "next/navigation";
import { Alert, Badge, Card, PageHeader } from "panel-frame-ui";
import type { ReactNode } from "react";
import { getPublicOrigin } from "@/lib/auth/config";
import { protectedResourceMetadataUrl } from "@/lib/auth/protected-resource";
import { requireDashboardIdentity } from "@/lib/auth/session";
import { GitHubSourcesCard } from "../../GitHubSourcesCard";
import { GoogleDriveSourcesCard } from "../../GoogleDriveSourcesCard";
import { SettingsAlerts } from "../../SettingsAlerts";
import { Status } from "../../ConnectionPrimitives";
import {
  loadConnectionSettingsBase,
  loadGitHubSettingsData,
  loadGoogleDriveSettingsData,
  loadSettingsAlerts,
  type SettingsSearchParams,
} from "../../load-settings-data";

type DetailLayoutProps = {
  title: string;
  description: string;
  children: ReactNode;
};

function DetailLayout({ title, description, children }: DetailLayoutProps) {
  return (
    <main className="page-content">
      <Link className="text-link connection-detail-back" href="/settings">
        ← All connections
      </Link>
      <PageHeader eyebrow="CONNECTION DETAILS" title={title} description={description} />
      <div className="connection-detail-content">{children}</div>
    </main>
  );
}

function EnvironmentSetupCard({
  ready,
  title,
  description,
  variables,
  note,
}: {
  ready: boolean;
  title: string;
  description: string;
  variables: string[];
  note?: string;
}) {
  return (
    <Card className="connection-card connection-detail-card">
      <div className="settings-connection-heading">
        <h2>{title}</h2>
        <Status ready={ready} />
      </div>
      <p>{description}</p>
      <div className="connection-action">
        <h3>Deployment environment settings</h3>
        <ul className="connection-env-list">
          {variables.map((variable) => (
            <li key={variable}>
              <code>{variable}</code>
            </li>
          ))}
        </ul>
        {note ? <p className="metric-note">{note}</p> : null}
      </div>
    </Card>
  );
}

export default async function ConnectionDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ connection: string }>;
  searchParams: Promise<SettingsSearchParams>;
}) {
  const { connection } = await params;
  if (
    ![
      "github",
      "google-drive",
      "perminister-dashboard",
      "perminister-mcp",
      "nanogres",
      "sentry8",
      "assistant-mcp",
    ].includes(connection)
  ) {
    notFound();
  }

  const identity = await requireDashboardIdentity("brain:read");
  const query = await searchParams;

  if (connection === "github") {
    const data = await loadGitHubSettingsData(identity);
    return (
      <DetailLayout
        title="GitHub"
        description="Connect GitHub accounts, select repositories, and manage indexing for this organization."
      >
        <SettingsAlerts
          alerts={loadSettingsAlerts(query)}
          organizationName={identity.organization.name}
        />
        <EnvironmentSetupCard
          description="GitHub OAuth settings are stored in the deployment environment. Each account grants repository access, and admins choose which repositories ProEngram indexes."
          note={`OAuth callback URL: ${data.githubCallbackUrl}`}
          ready={data.githubOAuthReady}
          title="GitHub OAuth setup"
          variables={[
            "GITHUB_OAUTH_CLIENT_ID",
            "GITHUB_OAUTH_CLIENT_SECRET",
            "GITHUB_TOKEN_ENCRYPTION_KEY",
          ]}
        />
        {!data.databaseReady ? (
          <Alert tone="warning">
            Configure the Nanogres runtime connection before adding accounts or repositories.{" "}
            <Link className="text-link" href="/settings/connections/nanogres">
              Open Nanogres setup
            </Link>
          </Alert>
        ) : null}
        <GitHubSourcesCard data={data} organizationName={identity.organization.name} />
      </DetailLayout>
    );
  }

  if (connection === "google-drive") {
    const data = await loadGoogleDriveSettingsData(identity);
    return (
      <DetailLayout
        title="Google Drive"
        description="Connect an organization Google account and select sources that ProEngram reads live through Google’s Drive MCP server."
      >
        <SettingsAlerts
          alerts={loadSettingsAlerts(query)}
          organizationName={identity.organization.name}
        />
        <EnvironmentSetupCard
          description="Google OAuth settings are stored in the deployment environment. Enable the Drive API and Drive MCP API, and mark this OAuth client as an AI-powered agent in Google Auth Platform."
          note={`OAuth callback URL: ${data.googleDriveCallbackUrl}. Google MCP endpoint: https://drivemcp.googleapis.com/mcp/v1self. ProEngram requests drive.readonly, a restricted scope. External/public use requires Google scope verification and may require a security assessment; Google documents an exception for apps used only within the developer's own organization.`}
          ready={data.googleDriveReady}
          title="Google Drive OAuth setup"
          variables={[
            "GOOGLE_DRIVE_OAUTH_CLIENT_ID",
            "GOOGLE_DRIVE_OAUTH_CLIENT_SECRET",
            "GOOGLE_DRIVE_TOKEN_ENCRYPTION_KEY",
          ]}
        />
        <EnvironmentSetupCard
          description="Google Model Armor screens live Google Drive text before the assistant MCP endpoint returns it. If configuration is missing or screening fails, the assistant will not receive Drive content."
          note="This integration exchanges Vercel OIDC for short-lived Google Cloud credentials. Do not create or upload a service-account key file. Configure a regional Model Armor template with prompt-injection and jailbreak detection enabled. Ready means all required variable names are present; successful use also requires valid GCP IAM bindings and a working template."
          ready={data.googleDriveModelArmorReady}
          title="Assistant content screening"
          variables={[
            "GOOGLE_DRIVE_MODEL_ARMOR_PROJECT_ID",
            "GOOGLE_DRIVE_MODEL_ARMOR_PROJECT_NUMBER",
            "GOOGLE_DRIVE_MODEL_ARMOR_POOL_ID",
            "GOOGLE_DRIVE_MODEL_ARMOR_PROVIDER_ID",
            "GOOGLE_DRIVE_MODEL_ARMOR_SERVICE_ACCOUNT",
            "GOOGLE_DRIVE_MODEL_ARMOR_LOCATION",
            "GOOGLE_DRIVE_MODEL_ARMOR_TEMPLATE_ID",
          ]}
        />
        <p className="metric-note">
          Setup guides: <a href="https://vercel.com/docs/oidc/gcp">Vercel OIDC for Google Cloud</a>{" "}
          and <a href="https://docs.cloud.google.com/model-armor">Google Cloud Model Armor</a>.
        </p>
        {!data.databaseReady ? (
          <Alert tone="warning">
            Configure the Nanogres runtime connection before connecting Google Drive.{" "}
            <Link className="text-link" href="/settings/connections/nanogres">
              Open Nanogres setup
            </Link>
          </Alert>
        ) : null}
        <GoogleDriveSourcesCard data={data} organizationName={identity.organization.name} />
      </DetailLayout>
    );
  }

  const data = await loadConnectionSettingsBase(identity);

  if (connection === "perminister-dashboard") {
    return (
      <DetailLayout
        title="Perminister dashboard"
        description="Dashboard sign-in and organization access are managed by the Perminister OIDC client."
      >
        <EnvironmentSetupCard
          description="Keep the client secret in the deployment environment. Register the exact callback URL with the dashboard client."
          note={`Dashboard callback URL: ${new URL("/auth/perminister/callback", getPublicOrigin()).toString()}. PERMINISTER_URL and PERMINISTER_PRODUCT_ID are optional overrides.`}
          ready={data.dashboardAuthReady}
          title="Dashboard OIDC client"
          variables={["PERMINISTER_DASHBOARD_CLIENT_ID", "PERMINISTER_DASHBOARD_CLIENT_SECRET"]}
        />
      </DetailLayout>
    );
  }

  if (connection === "perminister-mcp") {
    return (
      <DetailLayout
        title="Perminister MCP client"
        description="The resource client validates remote assistant tokens and current organization grants."
      >
        <EnvironmentSetupCard
          description="Keep the resource client credentials in the deployment environment. The resource URI and scopes must match the values registered with Perminister."
          note={`MCP resource URI: ${data.mcpUrl}`}
          ready={data.mcpAuthReady}
          title="MCP resource client"
          variables={["PERMINISTER_MCP_CLIENT_ID", "PERMINISTER_MCP_CLIENT_SECRET"]}
        />
        <p className="metric-note">
          Optional overrides: PERMINISTER_URL, PERMINISTER_PRODUCT_ID, PERMINISTER_MCP_RESOURCE_URI,
          PERMINISTER_MCP_SCOPES, and PERMINISTER_ISSUER. Default scopes: brain:read brain:feedback
          policy:read result:save knowledge:propose.
        </p>
      </DetailLayout>
    );
  }

  if (connection === "nanogres") {
    return (
      <DetailLayout
        title="Nanogres PostgreSQL"
        description="ProEngram uses short-lived Nanogres workload certificates and least-privilege database roles."
      >
        <EnvironmentSetupCard
          description="Set these values in the deployment environment and grant the exact Vercel OIDC identity in Nanogres. The app does not store a database password or connection URL."
          note="NANOGRES_IDENTITY_URL is optional and defaults to the Nanogres workload identity endpoint. Vercel supplies the workload token at runtime. Apply numbered database migrations with pnpm db:migrate after granting the deployment identity."
          ready={data.databaseReady}
          title="Runtime database connection"
          variables={[
            "NANOGRES_ORGANIZATION_ID",
            "NANOGRES_DATABASE",
            "NANOGRES_RUNTIME_ROLE",
            "NANOGRES_MIGRATION_ROLE",
            "NANOGRES_MIGRATION_OWNER_ROLE",
          ]}
        />
      </DetailLayout>
    );
  }

  if (connection === "sentry8") {
    return (
      <DetailLayout
        title="Sentry8 policy snapshots"
        description="Manage reviewed policy snapshots for the company knowledge space."
      >
        <Card className="connection-card connection-detail-card">
          <Badge tone="warning">Adapter required</Badge>
          <h2>Policy snapshot connection</h2>
          <p>
            The policy library accepts reviewed snapshots. Live policy sync and enforcement for
            direct ProEngram MCP calls require a supported adapter that preserves user identity.
          </p>
          <p className="connection-status">
            <Link className="pf-button pf-button-secondary" href="/policies">
              Open policy library
            </Link>
          </p>
        </Card>
      </DetailLayout>
    );
  }

  if (connection === "assistant-mcp") {
    const metadataUrl = protectedResourceMetadataUrl();
    return (
      <DetailLayout
        title="Assistant MCP endpoint"
        description="Connect ChatGPT, Claude, or another remote MCP client to the ProEngram company brain."
      >
        <Card className="connection-card connection-detail-card">
          <div className="settings-connection-heading">
            <h2>Remote MCP connection</h2>
            <Badge tone={data.mcpAuthReady ? "success" : "warning"}>
              {data.mcpAuthReady ? "Available" : "Needs setup"}
            </Badge>
          </div>
          <p>
            Add this resource URI in the assistant’s MCP connection settings. Each assistant uses
            its own Perminister user authorization flow.
          </p>
          <div className="connection-action">
            <h3>MCP resource URI</h3>
            <p className="connection-status">
              <code>{data.mcpUrl}</code>
            </p>
            <h3>Protected resource discovery</h3>
            <p className="connection-status">
              <a className="text-link" href={metadataUrl}>
                {metadataUrl}
              </a>
            </p>
          </div>
        </Card>
      </DetailLayout>
    );
  }

  notFound();
}
