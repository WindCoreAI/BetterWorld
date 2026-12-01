/**
 * Auth Routes Index (Sprint 6)
 *
 * Applies IP-based rate limiting to sensitive auth endpoints
 * to prevent brute-force and mass-registration attacks.
 */

import { Hono } from "hono";
import { createMiddleware } from "hono/factory";

import login from "./login.js";
import logout from "./logout.js";
import oauth from "./oauth.js";
import refresh from "./refresh.js";
import register from "./register.js";
import resendCode from "./resendCode.js";
import verifyEmail from "./verifyEmail.js";
import { logger } from "../../middleware/logger.js";
import { getClientIp } from "../../middleware/rate-limit.js";

const auth = new Hono();

/**
 * IP-based rate limiter for auth endpoints.
 * Uses a separate Redis key namespace from the global rate limiter.
 */
function authRateLimit(opts: { limit: number; windowSec: number; prefix: string }) {
  return createMiddleware(async (c, next) => {
    const { getRedis } = await import("../../lib/container.js");
    const redis = getRedis();
    if (!redis) {
      // Degraded mode — allow requests if Redis is down
      await next();
      return;
    }

    // The same client-address rules as the global limiter. This used to take the
    // first X-Forwarded-For entry as sent by the client: a caller could choose a
    // new bucket for every attempt, and wherever no proxy set the header every
    // visitor shared the bucket "unknown" — three sign-ups per five minutes for
    // the whole instance.
    const ip = getClientIp(c);
    const key = `auth:rl:${opts.prefix}:${ip}`;
    const now = Date.now();
    const windowMs = opts.windowSec * 1000;

    const pipeline = redis.pipeline();
    pipeline.zremrangebyscore(key, 0, now - windowMs);
    pipeline.zcard(key);
    pipeline.zadd(key, now, `${now}:${Math.random()}`);
    pipeline.expire(key, opts.windowSec + 1);

    const results = await pipeline.exec();
    const count = (results?.[1]?.[1] as number) ?? 0;

    if (count >= opts.limit) {
      logger.warn({ ip, prefix: opts.prefix, count }, "Auth rate limit exceeded");
      c.header("Retry-After", String(opts.windowSec));
      return c.json(
        { ok: false, error: { code: "RATE_LIMITED" as const, message: "Too many attempts. Please try again later." }, requestId: c.get("requestId") },
        429,
      );
    }

    await next();
  });
}

/** A per-IP limit that an operator can change, e.g. for an event where many people sign up from one network. */
function limitFromEnv(name: string, fallback: number): number {
  const value = Number.parseInt(process.env[name] ?? "", 10);
  return Number.isInteger(value) && value > 0 ? value : fallback;
}

// Apply rate limits to sensitive endpoints (all per client IP, per 5 minutes)
// Login: 20 attempts
auth.use("/login/*", authRateLimit({ limit: limitFromEnv("AUTH_LOGIN_LIMIT", 20), windowSec: 300, prefix: "login" }));
// Register: 3 accounts
auth.use("/register/*", authRateLimit({ limit: limitFromEnv("AUTH_REGISTER_LIMIT", 3), windowSec: 300, prefix: "register" }));
// Verify email: 10 attempts (6-digit brute-force protection)
auth.use("/verify-email/*", authRateLimit({ limit: limitFromEnv("AUTH_VERIFY_LIMIT", 10), windowSec: 300, prefix: "verify" }));

// Email/Password routes
auth.route("/register", register);
auth.route("/verify-email", verifyEmail);
auth.route("/resend-code", resendCode);
auth.route("/login", login);
auth.route("/refresh", refresh);
auth.route("/logout", logout);

// OAuth routes
auth.route("/oauth", oauth);

export default auth;
