/**
 * Reading Postgres error codes off a failed query.
 *
 * The driver puts the five-character SQLSTATE on the error it throws. Since
 * drizzle-orm 0.44 that error is no longer thrown as-is: it is wrapped in a
 * DrizzleQueryError and kept as `cause`. Code that checked `err.code` directly
 * stopped recognising the failure and let it through as a 500, so always go
 * through these helpers.
 */

const SQLSTATE = /^[0-9A-Z]{5}$/;
const MAX_CAUSE_DEPTH = 5;

/** SQLSTATE of the database error behind `err`, or null if there is none. */
export function pgErrorCode(err: unknown): string | null {
  let current: unknown = err;
  for (let depth = 0; depth < MAX_CAUSE_DEPTH && current && typeof current === "object"; depth++) {
    const code = (current as { code?: unknown }).code;
    if (typeof code === "string" && SQLSTATE.test(code)) return code;
    current = (current as { cause?: unknown }).cause;
  }
  return null;
}

/** 23505: a unique index or constraint rejected the row. */
export function isUniqueViolation(err: unknown): boolean {
  return pgErrorCode(err) === "23505";
}
