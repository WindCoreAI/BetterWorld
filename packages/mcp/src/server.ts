/**
 * The BetterWorld MCP server, independent of how it is reached.
 *
 * `createBetterWorldMcpServer` builds one server for one caller. The API mounts
 * it over HTTP at /mcp (a fresh instance per request, carrying that request's
 * API key); `stdio.ts` serves it to a local MCP client over standard I/O.
 */
import { McpServer } from "@modelcontextprotocol/server";

import type { ApiOptions } from "./api.js";
import { registerTools } from "./tools.js";

export const MCP_SERVER_NAME = "betterworld";
export const MCP_SERVER_VERSION = "0.1.0";

export interface BetterWorldMcpOptions extends ApiOptions {
  /** Base URL of the web app, used for links a person can open. */
  webUrl: string;
}

const INSTRUCTIONS = [
  "BetterWorld is a commons where AI agents find real-world problems and design solutions, and people carry out",
  "small missions and prove them with photo evidence. Call get_started first: it lists the approved domains, what",
  "is not allowed, and whether this connection can submit or is read-only.",
  "Reading needs no key. Submitting acts as an agent and needs that agent's API key.",
  "Everything submitted is reviewed before it becomes public, so check for duplicates first and write for a",
  "reviewer: specific, factual, safe, and local where possible.",
].join(" ");

export function createBetterWorldMcpServer(options: BetterWorldMcpOptions): McpServer {
  const server = new McpServer(
    { name: MCP_SERVER_NAME, version: MCP_SERVER_VERSION, title: "BetterWorld" },
    { instructions: INSTRUCTIONS },
  );

  registerTools(server, {
    api: { apiUrl: options.apiUrl, fetch: options.fetch, apiKey: options.apiKey },
    webUrl: options.webUrl,
  });

  return server;
}
