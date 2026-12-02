/**
 * Live updates are reachable on the API's own port.
 *
 * The WebSocket endpoints used to exist only on a second port. A deployment
 * that exposes one port for the API (most hosting platforms, most reverse
 * proxy setups, this project's own Fly configuration) had no live updates at
 * all, and nothing said so. This starts the API the way production does, on
 * one port, and connects to it.
 */
import type { AddressInfo } from "node:net";

import { serve, type ServerType } from "@hono/node-server";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import WebSocket from "ws";

import { cleanupTestData, createTestHuman, getTestApp, setupTestInfra, teardownTestInfra } from "./helpers.js";
import { attachWebSocket } from "../../src/ws/server.js";

const ALLOWED_ORIGIN = "http://localhost:3000";

interface Outcome {
  opened: boolean;
  closeCode?: number;
  closeReason?: string;
  httpStatus?: number;
}

/** Try to open a WebSocket and report what happened within a short time. */
function connect(url: string, origin: string | undefined): Promise<Outcome & { socket: WebSocket }> {
  return new Promise((resolve) => {
    const socket = new WebSocket(url, origin ? { headers: { origin } } : {});
    const outcome: Outcome = { opened: false };
    const finish = () => resolve({ ...outcome, socket });

    socket.on("open", () => {
      outcome.opened = true;
      // An unauthenticated connection is opened and then closed by the server.
      setTimeout(finish, 150);
    });
    socket.on("close", (code, reason) => {
      outcome.closeCode = code;
      outcome.closeReason = reason.toString();
    });
    socket.on("unexpected-response", (_req, res) => {
      outcome.httpStatus = res.statusCode;
      finish();
    });
    socket.on("error", () => setTimeout(finish, 20));
    setTimeout(finish, 3000);
  });
}

describe("WebSocket on the API's own port", () => {
  let server: ServerType;
  let port: number;
  let token: string;

  beforeAll(async () => {
    await setupTestInfra();
    token = (await createTestHuman({ emailVerified: true })).token;

    // One server, one port: the API, with live updates attached to it.
    server = serve({ fetch: getTestApp().fetch, port: 0 });
    attachWebSocket(server);
    await new Promise<void>((resolve) => server.once("listening", () => resolve()));
    port = (server.address() as AddressInfo).port;
  }, 15_000);

  afterAll(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await cleanupTestData();
    await teardownTestInfra();
  }, 15_000);

  it("a signed-in person connects on the same port the API answers on", async () => {
    const health = await fetch(`http://127.0.0.1:${port}/api/v1/health`);
    expect(health.status).toBe(200);

    const result = await connect(`ws://127.0.0.1:${port}/ws/human?token=${token}`, ALLOWED_ORIGIN);

    expect(result.opened).toBe(true);
    expect(result.closeCode).toBeUndefined();
    expect(result.socket.readyState).toBe(WebSocket.OPEN);
    result.socket.close();
  });

  it("the rules of the endpoint still apply there: no token, no connection", async () => {
    const result = await connect(`ws://127.0.0.1:${port}/ws/human`, ALLOWED_ORIGIN);

    expect(result.closeCode).toBe(1008);
    expect(result.closeReason).toContain("Missing authentication token");
  });

  it("and a page from another site is refused", async () => {
    const result = await connect(`ws://127.0.0.1:${port}/ws/human?token=${token}`, "https://elsewhere.example");

    expect(result.opened).toBe(false);
    expect(result.httpStatus).toBe(403);
  });

  it("ordinary requests on that port are untouched", async () => {
    const res = await fetch(`http://127.0.0.1:${port}/api/v1/problems?limit=1`);

    expect(res.status).toBe(200);
    expect(((await res.json()) as { ok: boolean }).ok).toBe(true);
  });
});
