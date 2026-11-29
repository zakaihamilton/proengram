import { handleOAuthCallback } from "@/lib/auth/oauth-routes";
import { connectGitHubAccount } from "@/lib/github/connections";
import { exchangeGitHubAuthorizationCode, fetchGitHubAccountProfile } from "@/lib/github/oauth";
import { getGitHubOAuthStateCookieName, verifyGitHubOAuthState } from "@/lib/github/oauth-state";

export const runtime = "nodejs";

export function GET(request: Request): Promise<Response> {
  return handleOAuthCallback(request, {
    connectionKey: "githubConnection",
    settingsPath: "/settings/connections/github",
    getStateCookieName: getGitHubOAuthStateCookieName,
    verifyState: verifyGitHubOAuthState,
    exchangeCode: exchangeGitHubAuthorizationCode,
    fetchProfile: fetchGitHubAccountProfile,
    connect: connectGitHubAccount,
  });
}
