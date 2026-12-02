import { AppError, RATE_LIMIT_DEFAULTS, AGENT_RATE_LIMIT_TIERS } from "@betterworld/shared";
import type { RateLimitRole, ClaimStatus } from "@betterworld/shared";
import type { Context } from "hono";
import { createMiddleware } from "hono/factory";

import type { AuthEnv } from "./auth.js";
import { logger } from "./logger.js";
import { parseTrustedProxies, resolveClientIp, type ProxyTrust } from "../lib/client-ip.js";

/**
 * Which connections are proxies whose forwarding headers are believed (see
 * lib/client-ip.ts). Read from TRUSTED_PROXIES, and read again if it changes.
 */
let proxyTrust: { setting: string | undefined; trust: ProxyTrust } | null = null;

function trustedProxies(): ProxyTrust {
  const setting = process.env.TRUSTED_PROXIES;
  if (!proxyTrust || proxyTrust.setting !== setting) {
    const trust = parseTrustedProxies(setting);
    if (trust.invalid.length > 0) {
      logger.warn(
        { invalid: trust.invalid },
        "TRUSTED_PROXIES has entries that are not addresses or ranges; they are ignored",
      );
    }
    proxyTrust = { setting, trust };
  }
  return proxyTrust.trust;
}

/** Proxies already reported as missing from TRUSTED_PROXIES, so each is reported once. */
const reportedUnlistedProxies = new Set<string>();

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
 * The client a request came from, for every per-address limit.
 *
 * 1. For a request the server makes to itself: the client of the outer request.
 * 2. On Fly.io: Fly-Client-IP, which the edge sets and a client cannot.
 * 3. Otherwise the address of the connection, unless that is a proxy, in which
 *    case what the proxy reports (lib/client-ip.ts has the rules).
 *
 * A header is never believed on its own. X-Real-IP used to be, so wherever the
 * API was reachable without a proxy that overwrites it, a caller could send a
 * different value with each request and no per-address limit applied to them,
 * the sign-in attempt limit included.
 */
export function getClientIp(c: Context): string {
  const internal = internalCallOf(c);
  if (internal) return internal.clientIp;

  // Fly's edge always sets this and strips any value the client sent. Anywhere
  // else it is just a header the client controls.
  const flyClientIp = process.env.FLY_APP_NAME ? c.req.header("Fly-Client-IP") : undefined;
  if (flyClientIp) {
    return flyClientIp.trim();
  }

  const result = resolveClientIp(
    {
      peer: socketAddress(c),
      forwardedFor: c.req.header("X-Forwarded-For"),
      realIp: c.req.header("X-Real-IP"),
    },
    trustedProxies(),
  );

  if (result.unlistedProxy && !reportedUnlistedProxies.has(result.unlistedProxy) && reportedUnlistedProxies.size < 50) {
    reportedUnlistedProxies.add(result.unlistedProxy);
    logger.warn(
      { proxy: result.unlistedProxy },
      "Requests are arriving through a proxy that TRUSTED_PROXIES does not list, so all of its visitors are " +
        "counted as one client and share one rate limit. Add its address to TRUSTED_PROXIES",
    );
  }

  return result.ip;
}

/**
 * Requests per minute allowed to one address without signing in. Everyone
 * behind that address shares it, so an operator can raise it with
 * RATE_LIMIT_PUBLIC where many people come from one address (a classroom, an
 * event, or every browser and tool on a machine running the platform in
 * Docker), or lower it under abuse.
 */
function publicLimit(): number {
  const value = Number.parseInt(process.env.RATE_LIMIT_PUBLIC ?? "", 10);
  return Number.isInteger(value) && value > 0 ? value : RATE_LIMIT_DEFAULTS.public.limit;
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
    const defaults =
      role === "public"
        ? { ...RATE_LIMIT_DEFAULTS.public, limit: publicLimit() }
        : RATE_LIMIT_DEFAULTS[role];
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
