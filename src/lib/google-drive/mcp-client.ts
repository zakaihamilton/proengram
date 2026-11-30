import "server-only";

import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

const DRIVE_MCP_ENDPOINT = "https://drivemcp.googleapis.com/mcp/v1self";

type GoogleDriveMcpReply = {
  structuredContent?: unknown;
  content?: Array<{ type: string; text?: string }>;
  isError?: boolean;
};

async function openDriveMcpClient(accessToken: string) {
  const client = new Client({ name: "ProEngram", version: "0.1.0" });
  const transport = new StreamableHTTPClientTransport(new URL(DRIVE_MCP_ENDPOINT), {
    requestInit: {
      cache: "no-store",
      headers: { Authorization: `Bearer ${accessToken}` },
    },
  });
  try {
    await client.connect(transport);
  } catch {
    await client.close().catch(() => undefined);
    throw new Error("Google Drive MCP is unavailable. Check the Google MCP API setup.");
  }
  return client;
}

function parseTextPayload<T>(reply: GoogleDriveMcpReply, toolName: string): T {
  if (reply.isError) {
    throw new Error("Google Drive could not complete the requested live operation.");
  }
  if (
    reply.structuredContent &&
    typeof reply.structuredContent === "object" &&
    !Array.isArray(reply.structuredContent)
  ) {
    return reply.structuredContent as T;
  }

  const text = (reply.content ?? [])
    .filter((entry) => entry.type === "text" && typeof entry.text === "string")
    .map((entry) => entry.text)
    .join("\n");
  if (!text) throw new Error("Google Drive MCP returned an empty result.");
  try {
    return JSON.parse(text) as T;
  } catch {
    if (toolName === "read_file_content") return { fileContent: text } as T;
    throw new Error("Google Drive MCP returned an unreadable result.");
  }
}

export async function callGoogleDriveMcpTool<T>(
  accessToken: string,
  toolName: "search_files" | "read_file_content" | "list_file_revisions",
  arguments_: Record<string, unknown>,
): Promise<T> {
  if (!accessToken.trim()) throw new Error("Google Drive authorization is unavailable.");
  const client = await openDriveMcpClient(accessToken);
  try {
    const reply = (await client.callTool({
      name: toolName,
      arguments: arguments_,
    })) as GoogleDriveMcpReply;
    return parseTextPayload<T>(reply, toolName);
  } catch (error) {
    if (error instanceof Error && error.message.startsWith("Google Drive")) throw error;
    throw new Error("Google Drive could not complete the requested live operation.");
  } finally {
    await client.close().catch(() => undefined);
  }
}
