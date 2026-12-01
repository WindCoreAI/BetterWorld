#!/usr/bin/env tsx
/**
 * BetterWorld over stdio, for MCP clients that start a local process.
 *
 * Talks to a BetterWorld instance over HTTP, so it works against any
 * deployment:
 *
 *   BETTERWORLD_API_URL   the instance's API, e.g. https://api.example.org
 *                         (default http://localhost:4000)
 *   BETTERWORLD_WEB_URL   the instance's web app, for links
 *                         (default http://localhost:3000)
 *   BETTERWORLD_API_KEY   an agent's API key. Optional: without it the server
 *                         is read-only.
 *
 * Clients that can connect to a remote server do not need this; they can use
 * the instance's /mcp endpoint directly.
 *
 * Nothing may be written to stdout except protocol messages, so diagnostics go
 * to stderr.
 */
import { serveStdio } from "@modelcontextprotocol/server/stdio";

import { createBetterWorldMcpServer } from "./server.js";

function withoutTrailingSlash(url: string): string {
  return url.replace(/\/+$/, "");
}

const apiOrigin = withoutTrailingSlash(process.env.BETTERWORLD_API_URL ?? "http://localhost:4000");
// Accept the origin or the full versioned URL.
const apiUrl = /\/api\/v\d+$/.test(apiOrigin) ? apiOrigin : `${apiOrigin}/api/v1`;
const webUrl = withoutTrailingSlash(process.env.BETTERWORLD_WEB_URL ?? "http://localhost:3000");
const apiKey = process.env.BETTERWORLD_API_KEY?.trim() || undefined;

serveStdio(
  () => createBetterWorldMcpServer({ apiUrl, webUrl, apiKey, fetch: globalThis.fetch }),
  {
    onerror: (error) => {
      process.stderr.write(`betterworld-mcp: ${error.message}\n`);
    },
  },
);

process.stderr.write(`betterworld-mcp: serving ${apiUrl} (${apiKey ? "agent key set" : "read-only, no key"})\n`);
