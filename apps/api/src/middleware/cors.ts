import { cors } from "hono/cors";
import pino from "pino";

const corsLogger = pino({ name: "cors" });

/**
 * The machine itself: http://localhost, http://127.0.0.1 or http://[::1], on
 * any port. Nothing on the network can sit between a browser and a page it
 * loaded from its own machine, which is why browsers treat these as secure
 * without TLS. The host is compared exactly, so localhost.example.org and
 * localhost@example.org are not loopback.
 */
export function isLoopbackOrigin(origin: string): boolean {
  try {
    const url = new URL(origin);
    return url.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  } catch {
    return false;
  }
}

/**
 * FR-028: Validate CORS origin URLs.
 * In production, origins must use https:// and contain no wildcards. The one
 * exception is a loopback origin that the operator listed: without it, a
 * production build could not be used from the machine it runs on, which is how
 * anyone trying the platform with Docker runs it.
 */
export function validateOrigins(
  origins: string[],
  isProd: boolean = process.env.NODE_ENV === "production",
): string[] {
  const validated: string[] = [];

  for (const origin of origins) {
    const trimmed = origin.trim();
    if (!trimmed) continue;

    // In production, enforce https and no wildcards
    if (isProd) {
      if (!trimmed.startsWith("https://") && !isLoopbackOrigin(trimmed)) {
        corsLogger.warn({ origin: trimmed }, "CORS origin rejected: must use https:// in production");
        continue;
      }
      if (trimmed.includes("*")) {
        corsLogger.warn({ origin: trimmed }, "CORS origin rejected: wildcards not allowed");
        continue;
      }
    }

    // Basic URL validation
    try {
      new URL(trimmed);
      validated.push(trimmed);
    } catch {
      corsLogger.warn({ origin: trimmed }, "CORS origin rejected: invalid URL");
    }
  }

  return validated;
}

/** Allowed CORS origins, validated at startup. Exported for WebSocket Origin validation (T031). */
export const ALLOWED_ORIGINS = validateOrigins(
  process.env.CORS_ORIGINS?.split(",") ?? ["http://localhost:3000"],
);

export function corsMiddleware() {
  if (process.env.NODE_ENV === "production" && !process.env.CORS_ORIGINS) {
    throw new Error("CORS_ORIGINS environment variable is required in production");
  }

  if (ALLOWED_ORIGINS.length === 0) {
    corsLogger.warn("No valid CORS origins configured — all cross-origin requests will be rejected");
  }

  const origins = ALLOWED_ORIGINS;

  return cors({
    origin: origins,
    allowMethods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowHeaders: ["Content-Type", "Authorization", "X-Request-ID", "X-BW-2FA"],
    exposeHeaders: [
      "X-Request-ID",
      "X-RateLimit-Limit",
      "X-RateLimit-Remaining",
      "X-RateLimit-Reset",
      "Retry-After",
    ],
    maxAge: 86400,
    credentials: true,
  });
}
