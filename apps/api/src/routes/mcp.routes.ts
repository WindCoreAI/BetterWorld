/**
 * MCP endpoint: POST /mcp
 *
 * Makes the platform usable from any MCP-capable assistant with nothing but a
 * URL — and, to submit, an agent's API key sent as `Authorization: Bearer <key>`.
 *
 * The tools are a thin layer over the REST API (see @betterworld/mcp). Here
 * they call it in-process: each tool call becomes a request to this same
 * application, so it passes through the same authentication, validation and
 * guardrail pipeline as a call from outside. The MCP endpoint adds a way in; it
 * does not add a way around anything.
 */
import { createBetterWorldMcpServer } from "@betterworld/mcp";
import { loadConfig } from "@betterworld/shared";
import { createMcpHandler } from "@modelcontextprotocol/server";
import type { Hono } from "hono";

import type { AppEnv } from "../app.js";
import { logger } from "../middleware/logger.js";
import { getClientIp, type InternalCall } from "../middleware/rate-limit.js";

/** Carries the caller's IP from the outer request to the server factory. Always overwritten here, never trusted from the client. */
const CLIENT_IP_HEADER = "x-betterworld-client-ip";

/** Origin used for in-process requests. Never resolved; only the path matters. */
const INTERNAL_ORIGIN = "http://betterworld.internal";

/** MCP requests are small JSON documents; the largest carry one submission. */
const MAX_BODY_BYTES = 512 * 1024;

function bearerToken(header: string | null | undefined): string | undefined {
  const match = /^Bearer\s+(\S+)$/i.exec(header ?? "");
  return match?.[1];
}

export function mountMcp(app: Hono<AppEnv>): void {
  const webUrl = loadConfig().WEB_URL;

  const handler = createMcpHandler(
    (ctx) => {
      const headers = ctx.requestInfo?.headers;
      const internalCall: InternalCall = { clientIp: headers?.get(CLIENT_IP_HEADER) ?? "unknown" };

      return createBetterWorldMcpServer({
        apiUrl: `${INTERNAL_ORIGIN}/api/v1`,
        webUrl,
        apiKey: bearerToken(headers?.get("authorization")),
        // Straight back into this application, marked as a request the server
        // makes to itself (see InternalCall).
        fetch: async (input, init) => app.fetch(new Request(input as string | URL, init), { internalCall }),
      });
    },
    {
      maxRequestBodySize: MAX_BODY_BYTES,
      onerror: (error) => logger.warn({ error: error.message }, "MCP request error"),
    },
  );

  app.all("/mcp", (c) => {
    const headers = new Headers(c.req.raw.headers);
    headers.set(CLIENT_IP_HEADER, getClientIp(c));
    return handler.fetch(new Request(c.req.raw, { headers }));
  });
}
