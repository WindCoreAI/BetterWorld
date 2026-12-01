import { AppError, RATE_LIMIT_DEFAULTS, AGENT_RATE_LIMIT_TIERS } from "@betterworld/shared";
import type { RateLimitRole, ClaimStatus } from "@betterworld/shared";
import type { Context } from "hono";
import { createMiddleware } from "hono/factory";

import type { AuthEnv } from "./auth.js";

/**
 * Trusted proxy CIDRs. Only trust X-Forwarded-For from these sources.
 * Configurable via TRUSTED_PROXIES env var (comma-separated IPs/CIDRs).
 * Fly.io sets Fly-Client-IP which is always trustworthy from their edge.
 */
const TRUSTED_PROXY_SET = new Set(
  (process.env.TRUSTED_PROXIES ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean),
);

/**
 * A request the server makes to itself: the MCP endpoint calling a REST route
 * in-process on behalf of whoever called it.
 *
 * It is passed as the application's `env` argument (`app.fetch(request, env)`),
 * which is built by the server and never from request data, so a client cannot
 * forge it the way it could forge a header.
 */
export interface InternalCall {
  /** IP of the client that made the outer request. */
  clientIp: string;
}

export function internalCallOf(c: Context): InternalCall | undefined {
  return (c.env as { internalCall?: InternalCall } | undefined)?.internalCall;
}

/** Address of the TCP peer, when the runtime exposes it (the Node server does; `app.request` in tests does not). */
function socketAddress(c: Context): string | undefined {
  const incoming = (c.env as { incoming?: { socket?: { remoteAddress?: string } } } | undefined)?.incoming;
  return incoming?.socket?.remoteAddress || undefined;
}

/**
 * Extract a reliable client IP for rate-limiting.
 *
 * Priority:
 * 1. The outer client's IP, for a request the server makes to itself
 * 2. Fly-Client-IP header — only when running on Fly.io, where the edge sets it
 * 3. X-Forwarded-For first hop — only if the connecting IP is a trusted proxy
 * 4. X-Real-IP (set by most reverse proxies), then the socket address
 */
export function getClientIp(c: Context): string {
  const internal = internalCallOf(c);
  if (internal) return internal.clientIp;

  // Fly's edge always sets this and strips any value the client sent. Anywhere
  // else it is just a header the client controls: trusting it let a caller pick
  // a new rate-limit bucket for every request.
  const flyClientIp = process.env.FLY_APP_NAME ? c.req.header("Fly-Client-IP") : undefined;
  if (flyClientIp) {
    return flyClientIp.trim();
  }

  // Only trust X-Forwarded-For if the immediate upstream is a known proxy
  const connectingIp = c.req.header("X-Real-IP") ?? "";
  if (TRUSTED_PROXY_SET.size > 0 && TRUSTED_PROXY_SET.has(connectingIp)) {
    const forwarded = c.req.header("X-Forwarded-For");
    if (forwarded) {
      const firstHop = forwarded.split(",")[0]?.trim();
      if (firstHop) return firstHop;
    }
  }

  // Fall back to X-Real-IP (set by most reverse proxies), then to the address
  // the connection actually came from, so that direct callers are not all
  // counted as one "unknown" client.
  return connectingIp || socketAddress(c) || "unknown";
}

/**
 * Redis sliding window rate limiter.
 * Uses a sorted set per key with timestamps as scores.
 * For agents, applies tiered limits based on claim status.
 */
export function rateLimit(overrides?: Partial<Record<RateLimitRole, { limit: number; window: number }>>) {
  return createMiddleware<AuthEnv>(async (c, next) => {
    // A request the server makes to itself was already counted by the global
    // limiter when the outer request came in; counting it there again would
    // charge one MCP tool call twice. Only that first, global check is skipped:
    // a limiter a route adds for itself still applies.
    if (internalCallOf(c) && !c.get("globalRateLimitWaived" as never)) {
      c.set("globalRateLimitWaived" as never, true as never);
      await next();
      return;
    }

    const { getRedis } = await import("../lib/container.js");
    const redis = getRedis();

    if (!redis) {
      // If Redis is unavailable, allow the request (degraded mode)
      await next();
      return;
    }

    const role = (c.get("authRole") ?? "public") as RateLimitRole;
    const defaults = RATE_LIMIT_DEFAULTS[role];
    let config = overrides?.[role]
      ? { ...defaults, ...overrides[role] }
      : { ...defaults };

    // For agents, apply tiered rate limiting
    if (role === "agent") {
      const agent = c.get("agent");
      if (agent) {
        // Priority: rateLimitOverride > claim tier > role default
        if (agent.rateLimitOverride != null) {
          config = { ...config, limit: agent.rateLimitOverride };
        } else {
          const claimStatus = agent.claimStatus as ClaimStatus;
          const tierLimit = AGENT_RATE_LIMIT_TIERS[claimStatus];
          if (tierLimit !== undefined) {
            config = { ...config, limit: tierLimit };
          }
        }
      }
    }

    // Determine the identifier
    let identifier: string;
    const agent = c.get("agent");
    const user = c.get("user");
    if (agent) {
      identifier = `agent:${agent.id}`;
    } else if (user) {
      identifier = `user:${user.sub}`;
    } else {
      // For public: use trusted client IP (not raw X-Forwarded-For)
      identifier = `ip:${getClientIp(c)}`;
    }

    const key = `ratelimit:${identifier}`;
    const now = Date.now();
    const windowMs = config.window * 1000;
    const windowStart = now - windowMs;

    // Atomic sliding window check using Redis pipeline
    const pipeline = redis.pipeline();
    pipeline.zremrangebyscore(key, 0, windowStart);
    pipeline.zcard(key);
    pipeline.zadd(key, now, `${now}:${Math.random()}`);
    pipeline.expire(key, config.window + 1);

    const results = await pipeline.exec();
    const currentCount = (results?.[1]?.[1] as number) ?? 0;

    const remaining = Math.max(0, config.limit - currentCount - 1);
    const resetTime = Math.ceil((now + windowMs) / 1000);

    // Set rate limit headers on every response
    c.header("X-RateLimit-Limit", String(config.limit));
    c.header("X-RateLimit-Remaining", String(remaining));
    c.header("X-RateLimit-Reset", String(resetTime));

    if (currentCount >= config.limit) {
      const retryAfter = Math.ceil(windowMs / 1000);
      c.header("Retry-After", String(retryAfter));
      throw new AppError("RATE_LIMITED", "Too many requests. Please try again later.", {
        retryAfter,
        limit: config.limit,
        window: config.window,
      });
    }

    await next();
  });
}
