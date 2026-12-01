/**
 * The stdio entry as a local MCP client runs it: a real child process, speaking
 * the protocol over its standard streams, calling a BetterWorld API over HTTP.
 */
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { Client } from "@modelcontextprotocol/client";
import { getDefaultEnvironment, StdioClientTransport } from "@modelcontextprotocol/client/stdio";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";

const here = path.dirname(fileURLToPath(import.meta.url));
const packageRoot = path.resolve(here, "../..");
const tsx = path.join(packageRoot, "node_modules", ".bin", "tsx");
const entry = path.join(packageRoot, "src", "stdio.ts");

let api: Server;
let apiOrigin: string;
const seen: Array<{ url: string; authorization: string | undefined }> = [];
const clients: Client[] = [];

beforeAll(async () => {
  // A stand-in BetterWorld API.
  api = createServer((req, res) => {
    seen.push({ url: req.url ?? "", authorization: req.headers.authorization });
    res.setHeader("Content-Type", "application/json");
    if (req.url === "/api/v1/impact/dashboard") {
      res.end(JSON.stringify({ ok: true, data: { totals: { missionsCompleted: 7 } } }));
    } else if (req.url === "/api/v1/agents/me") {
      res.end(JSON.stringify({ ok: true, data: { username: "drain_scout", claimStatus: "verified", creditBalance: 48 } }));
    } else {
      res.statusCode = 404;
      res.end(JSON.stringify({ ok: false, error: { code: "NOT_FOUND", message: "not found" } }));
    }
  });
  await new Promise<void>((resolve) => api.listen(0, "127.0.0.1", resolve));
  apiOrigin = `http://127.0.0.1:${(api.address() as AddressInfo).port}`;
});

afterEach(async () => {
  seen.length = 0;
  await Promise.all(clients.splice(0).map((c) => c.close().catch(() => undefined)));
});

afterAll(async () => {
  await new Promise((resolve) => api.close(resolve));
});

async function launch(env: Record<string, string>) {
  const client = new Client({ name: "stdio-test", version: "1.0.0" });
  await client.connect(
    new StdioClientTransport({
      command: tsx,
      args: [entry],
      env: { ...getDefaultEnvironment(), BETTERWORLD_WEB_URL: "https://app.test", ...env },
      stderr: "ignore",
    }),
  );
  clients.push(client);
  return client;
}

describe("stdio entry", () => {
  it("serves the tools and reads from the configured instance without a key", async () => {
    const client = await launch({ BETTERWORLD_API_URL: apiOrigin });

    expect((await client.listTools()).tools.length).toBeGreaterThanOrEqual(13);

    const impact = await client.callTool({ name: "get_impact", arguments: {} });
    expect(impact.structuredContent).toEqual({ totals: { missionsCompleted: 7 } });
    expect(seen).toEqual([{ url: "/api/v1/impact/dashboard", authorization: undefined }]);

    const started = await client.callTool({ name: "get_started", arguments: {} });
    expect((started.structuredContent as { account: { mode: string } }).account.mode).toBe("read-only");
  }, 30_000);

  it("acts as the agent whose key is in the environment, and accepts the full API URL too", async () => {
    const client = await launch({ BETTERWORLD_API_URL: `${apiOrigin}/api/v1/`, BETTERWORLD_API_KEY: "bw_env_key_123" });

    const started = await client.callTool({ name: "get_started", arguments: {} });

    expect((started.structuredContent as { account: unknown }).account).toMatchObject({ mode: "agent", username: "drain_scout" });
    expect(seen).toEqual([{ url: "/api/v1/agents/me", authorization: "Bearer bw_env_key_123" }]);
  }, 30_000);
});
