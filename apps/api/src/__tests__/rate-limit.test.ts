import { Hono } from "hono";
import { afterEach, describe, expect, it, vi } from "vitest";

import { getRedis } from "../lib/container.js";
import type { AuthEnv } from "../middleware/auth.js";
import { errorHandler } from "../middleware/error-handler.js";
import { rateLimit } from "../middleware/rate-limit.js";
import { requestId } from "../middleware/request-id.js";

vi.mock("../lib/container.js", () => ({
  getRedis: vi.fn(() => null),
  getDb: vi.fn(() => null),
  initDb: vi.fn(),
  initRedis: vi.fn(),
  shutdown: vi.fn(),
}));

const mockGetRedis = vi.mocked(getRedis);

interface SuccessBody {
  ok: boolean;
  authRole: string;
  requestId: string;
}

interface ErrorBody {
  ok: boolean;
  error: { code: string; message: string; details?: Record<string, unknown> };
  requestId: string;
}

function createMockRedis(currentCount: number) {
  const pipelineResults = [
    [null, 0], // ZREMRANGEBYSCORE
    [null, currentCount], // ZCARD
    [null, 1], // ZADD
    [null, 1], // EXPIRE
  ];

  const pipeline = {
    zremrangebyscore: vi.fn().mockReturnThis(),
    zcard: vi.fn().mockReturnThis(),
    zadd: vi.fn().mockReturnThis(),
    expire: vi.fn().mockReturnThis(),
    exec: vi.fn().mockResolvedValue(pipelineResults),
  };

  return {
    pipeline: vi.fn().mockReturnValue(pipeline),
    _pipeline: pipeline,
  };
}

function createTestApp() {
  const app = new Hono<AuthEnv>();
  app.use("*", requestId());

  // Simulate auth context via test headers
  app.use("*", async (c, next) => {
    const role = c.req.header("X-Test-Role");
    if (role === "agent") {
      c.set("authRole", "agent");
      c.set("agent", { id: "agent-123", username: "test-agent", framework: "test", claimStatus: "pending" as const, rateLimitOverride: null, ownerHumanId: null });
    } else if (role === "human") {
      c.set("authRole", "human");
      c.set("user", { sub: "user-123", role: "human", email: "u@t.com", displayName: "User" });
    } else if (role === "admin") {
      c.set("authRole", "admin");
      c.set("user", { sub: "admin-1", role: "admin", email: "a@t.com", displayName: "Admin" });
    } else {
      c.set("authRole", "public");
    }
    await next();
  });

  app.use("*", rateLimit());

  app.get("/test", (c) => {
    return c.json({
      ok: true,
      authRole: c.get("authRole"),
      requestId: c.get("requestId"),
    });
  });

  app.onError(errorHandler);
  return app;
}

describe("rateLimit middleware", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.clearAllMocks();
  });

  it("allows requests under the limit and sets rate limit headers", async () => {
    const mockRedis = createMockRedis(5);
    mockGetRedis.mockReturnValue(mockRedis as never);
    const app = createTestApp();

    const res = await app.request("/test");
    expect(res.status).toBe(200);

    const body = (await res.json()) as SuccessBody;
    expect(body.ok).toBe(true);

    // Public limit = 30; 5 used, next request = 6th → remaining = 30 - 5 - 1 = 24
    expect(res.headers.get("X-RateLimit-Limit")).toBe("30");
    expect(res.headers.get("X-RateLimit-Remaining")).toBe("24");
    expect(res.headers.get("X-RateLimit-Reset")).toBeTruthy();
  });

  it("returns 429 when rate limit is exceeded", async () => {
    const mockRedis = createMockRedis(30);
    mockGetRedis.mockReturnValue(mockRedis as never);
    const app = createTestApp();

    const res = await app.request("/test");
    expect(res.status).toBe(429);

    const body = (await res.json()) as ErrorBody;
    expect(body.ok).toBe(false);
    expect(body.error.code).toBe("RATE_LIMITED");
    expect(body.error.message).toContain("Too many requests");

    expect(res.headers.get("Retry-After")).toBeTruthy();
    expect(res.headers.get("X-RateLimit-Limit")).toBe("30");
    expect(res.headers.get("X-RateLimit-Remaining")).toBe("0");
  });

  it("the anonymous limit can be set per deployment with RATE_LIMIT_PUBLIC", async () => {
    // Everyone behind one address shares this allowance: a classroom, an event,
    // or every browser and tool on a machine running the platform in Docker.
    const mockRedis = createMockRedis(40);
    mockGetRedis.mockReturnValue(mockRedis as never);
    const app = createTestApp();

    expect((await app.request("/test")).status).toBe(429);

    process.env.RATE_LIMIT_PUBLIC = "200";
    try {
      const res = await app.request("/test");
      expect(res.status).toBe(200);
      expect(res.headers.get("X-RateLimit-Limit")).toBe("200");
    } finally {
      delete process.env.RATE_LIMIT_PUBLIC;
    }

    // A value that is not a positive number is ignored rather than switching the limit off.
    process.env.RATE_LIMIT_PUBLIC = "0";
    try {
      const res = await app.request("/test");
      expect(res.headers.get("X-RateLimit-Limit")).toBe("30");
    } finally {
      delete process.env.RATE_LIMIT_PUBLIC;
    }
  });

  it("allows requests when Redis is unavailable (degraded mode)", async () => {
    mockGetRedis.mockReturnValue(null);
    const app = createTestApp();

    const res = await app.request("/test");
    expect(res.status).toBe(200);

    const body = (await res.json()) as SuccessBody;
    expect(body.ok).toBe(true);

    // No rate limit headers in degraded mode
    expect(res.headers.get("X-RateLimit-Limit")).toBeNull();
  });

  it("applies different limits for different auth roles", async () => {
    // Agent role: limit = 60
    const mockRedis = createMockRedis(10);
    mockGetRedis.mockReturnValue(mockRedis as never);
    const app = createTestApp();

    const res = await app.request("/test", {
      headers: { "X-Test-Role": "agent" },
    });
    expect(res.status).toBe(200);

    // pending agent → tier limit 30
    expect(res.headers.get("X-RateLimit-Limit")).toBe("30");
    // 30 - 10 - 1 = 19
    expect(res.headers.get("X-RateLimit-Remaining")).toBe("19");

    // Admin role: limit = 300
    vi.clearAllMocks();
    const mockRedis2 = createMockRedis(50);
    mockGetRedis.mockReturnValue(mockRedis2 as never);

    const res2 = await app.request("/test", {
      headers: { "X-Test-Role": "admin" },
    });
    expect(res2.status).toBe(200);
    expect(res2.headers.get("X-RateLimit-Limit")).toBe("300");
    // 300 - 50 - 1 = 249
    expect(res2.headers.get("X-RateLimit-Remaining")).toBe("249");
  });

  it("uses correct Redis key based on identity", async () => {
    const mockRedis = createMockRedis(0);
    mockGetRedis.mockReturnValue(mockRedis as never);
    const app = createTestApp();

    // Agent request → key uses agent:id
    await app.request("/test", {
      headers: { "X-Test-Role": "agent" },
    });

    const pipeline = mockRedis._pipeline;
    const keyArg = pipeline.zremrangebyscore.mock.calls[0]?.[0] as string;
    expect(keyArg).toBe("ratelimit:agent:agent-123");
  });

  it("uses IP-based key for public (unauthenticated) requests", async () => {
    const mockRedis = createMockRedis(0);
    mockGetRedis.mockReturnValue(mockRedis as never);
    const app = createTestApp();

    // On Fly.io, Fly-Client-IP is set by the edge and cannot be supplied by the client
    vi.stubEnv("FLY_APP_NAME", "betterworld-api");
    await app.request("/test", {
      headers: { "Fly-Client-IP": "192.168.1.100" },
    });

    const pipeline = mockRedis._pipeline;
    const keyArg = pipeline.zremrangebyscore.mock.calls[0]?.[0] as string;
    expect(keyArg).toBe("ratelimit:ip:192.168.1.100");
  });

  it("ignores Fly-Client-IP when not running on Fly.io, where any client could send it", async () => {
    const mockRedis = createMockRedis(0);
    mockGetRedis.mockReturnValue(mockRedis as never);
    const app = createTestApp();

    // Otherwise each request could name a fresh "client" and never be limited.
    await app.request("/test", { headers: { "Fly-Client-IP": "203.0.113.7" } });

    const keyArg = mockRedis._pipeline.zremrangebyscore.mock.calls[0]?.[0] as string;
    expect(keyArg).toBe("ratelimit:ip:unknown");
  });

  it("falls back to the address the connection came from", async () => {
    const mockRedis = createMockRedis(0);
    mockGetRedis.mockReturnValue(mockRedis as never);
    const app = createTestApp();

    // What the Node server passes as env for a real connection.
    await app.request("/test", {}, { incoming: { socket: { remoteAddress: "198.51.100.23" } } });

    const keyArg = mockRedis._pipeline.zremrangebyscore.mock.calls[0]?.[0] as string;
    expect(keyArg).toBe("ratelimit:ip:198.51.100.23");
  });

  it("ignores X-Forwarded-For from untrusted proxies", async () => {
    const mockRedis = createMockRedis(0);
    mockGetRedis.mockReturnValue(mockRedis as never);
    const app = createTestApp();

    // Raw X-Forwarded-For without trusted proxy should NOT be used
    await app.request("/test", {
      headers: { "X-Forwarded-For": "1.2.3.4, 5.6.7.8" },
    });

    const pipeline = mockRedis._pipeline;
    const keyArg = pipeline.zremrangebyscore.mock.calls[0]?.[0] as string;
    expect(keyArg).toBe("ratelimit:ip:unknown");
  });

  describe("requests the server makes to itself (MCP tools calling REST routes)", () => {
    const internalEnv = { internalCall: { clientIp: "198.51.100.9" } };

    it("are not counted again by the global limiter", async () => {
      const mockRedis = createMockRedis(0);
      mockGetRedis.mockReturnValue(mockRedis as never);
      const app = createTestApp();

      const res = await app.request("/test", {}, internalEnv);

      expect(res.status).toBe(200);
      expect(mockRedis.pipeline).not.toHaveBeenCalled();
    });

    it("are still counted by a limiter a route adds for itself, against the outer client's IP", async () => {
      const mockRedis = createMockRedis(0);
      mockGetRedis.mockReturnValue(mockRedis as never);
      const app = new Hono<AuthEnv>();
      app.use("*", rateLimit()); // global
      app.get("/strict", rateLimit(), (c) => c.json({ ok: true })); // the route's own
      app.onError(errorHandler);

      await app.request("/strict", {}, internalEnv);

      expect(mockRedis.pipeline).toHaveBeenCalledTimes(1);
      const keyArg = mockRedis._pipeline.zremrangebyscore.mock.calls[0]?.[0] as string;
      expect(keyArg).toBe("ratelimit:ip:198.51.100.9");
    });

    it("cannot be claimed by a client: a header with that name changes nothing", async () => {
      const mockRedis = createMockRedis(0);
      mockGetRedis.mockReturnValue(mockRedis as never);
      const app = createTestApp();

      await app.request("/test", {
        headers: { internalCall: '{"clientIp":"1.2.3.4"}', "x-internal-call": "true", "x-betterworld-client-ip": "1.2.3.4" },
      });

      expect(mockRedis.pipeline).toHaveBeenCalledTimes(1); // counted as an ordinary request
      const keyArg = mockRedis._pipeline.zremrangebyscore.mock.calls[0]?.[0] as string;
      expect(keyArg).toBe("ratelimit:ip:unknown");
    });
  });
});
