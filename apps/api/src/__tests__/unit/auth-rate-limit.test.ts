/**
 * Sign-up, sign-in and email verification attempts are limited per client.
 *
 * "Per client" has to mean the address the request really came from. It used to
 * be the first X-Forwarded-For entry exactly as the caller sent it — so a
 * caller could pick a fresh bucket for every attempt — and "unknown" when the
 * header was absent, which put every visitor of a directly exposed instance in
 * one bucket: three sign-ups per five minutes for everybody together.
 */
import { Hono } from "hono";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const pipelineCalls: string[] = [];
let currentCount = 0;

vi.mock("../../lib/container.js", () => ({
  getDb: vi.fn(() => null),
  getRedis: vi.fn(() => ({
    pipeline: () => {
      const pipeline = {
        zremrangebyscore: (key: string) => {
          pipelineCalls.push(key);
          return pipeline;
        },
        zcard: () => pipeline,
        zadd: () => pipeline,
        expire: () => pipeline,
        exec: async () => [
          [null, 0],
          [null, currentCount],
          [null, 1],
          [null, 1],
        ],
      };
      return pipeline;
    },
  })),
}));

async function buildApp() {
  vi.resetModules();
  const { default: auth } = await import("../../routes/auth/index.js");
  const app = new Hono();
  app.route("/", auth);
  return app;
}

const register = (app: Hono, headers: Record<string, string> = {}, env?: unknown) =>
  app.request(
    "/register",
    { method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: "{}" },
    env as never,
  );

const fromAddress = (remoteAddress: string) => ({ incoming: { socket: { remoteAddress } } });

describe("auth attempt limits", () => {
  beforeEach(() => {
    pipelineCalls.length = 0;
    currentCount = 0;
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("counts attempts against the address the connection came from", async () => {
    const app = await buildApp();

    await register(app, {}, fromAddress("198.51.100.23"));
    await register(app, {}, fromAddress("203.0.113.9"));

    expect(pipelineCalls).toEqual(["auth:rl:register:198.51.100.23", "auth:rl:register:203.0.113.9"]);
  });

  it("does not let the caller choose its bucket with X-Forwarded-For", async () => {
    const app = await buildApp();

    await register(app, { "X-Forwarded-For": "1.1.1.1" }, fromAddress("198.51.100.23"));
    await register(app, { "X-Forwarded-For": "2.2.2.2" }, fromAddress("198.51.100.23"));

    expect(pipelineCalls).toEqual(["auth:rl:register:198.51.100.23", "auth:rl:register:198.51.100.23"]);
  });

  it("refuses with 429 once the limit is reached", async () => {
    const app = await buildApp();
    currentCount = 3; // the default sign-up limit

    const res = await register(app, {}, fromAddress("198.51.100.23"));

    expect(res.status).toBe(429);
    expect(res.headers.get("Retry-After")).toBe("300");
    expect(await res.json()).toMatchObject({ ok: false, error: { code: "RATE_LIMITED" } });
  });

  it("lets an operator raise the sign-up limit, e.g. for an event on one network", async () => {
    vi.stubEnv("AUTH_REGISTER_LIMIT", "25");
    const app = await buildApp();
    currentCount = 3;

    const res = await register(app, {}, fromAddress("198.51.100.23"));

    expect(res.status).not.toBe(429);
  });

  it("ignores a limit setting that is not a positive number", async () => {
    vi.stubEnv("AUTH_REGISTER_LIMIT", "0");
    const app = await buildApp();
    currentCount = 3;

    expect((await register(app, {}, fromAddress("198.51.100.23"))).status).toBe(429);
  });
});
