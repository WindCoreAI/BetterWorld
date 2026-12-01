/**
 * Postgres error codes must be readable whether the driver's error arrives
 * bare or wrapped by the ORM (drizzle-orm >= 0.44 wraps it and keeps it as `cause`).
 */
import { DrizzleQueryError } from "drizzle-orm/errors";
import { describe, expect, it } from "vitest";

import { isUniqueViolation, pgErrorCode } from "../../lib/db-errors.js";

function driverError(code: string): Error {
  return Object.assign(new Error("duplicate key value violates unique constraint"), { code });
}

describe("pgErrorCode", () => {
  it("reads the code from a bare driver error", () => {
    expect(pgErrorCode(driverError("23505"))).toBe("23505");
  });

  it("reads the code through the ORM's wrapper", () => {
    const wrapped = new DrizzleQueryError("insert into agents ...", [], driverError("23505"));

    expect((wrapped as { code?: unknown }).code).toBeUndefined(); // why a direct check stopped working
    expect(pgErrorCode(wrapped)).toBe("23505");
  });

  it("returns null when there is no database error behind it", () => {
    expect(pgErrorCode(new Error("boom"))).toBeNull();
    expect(pgErrorCode(null)).toBeNull();
    expect(pgErrorCode("23505")).toBeNull();
  });

  it("ignores codes that are not SQLSTATEs", () => {
    expect(pgErrorCode(Object.assign(new Error("refused"), { code: "ECONNREFUSED" }))).toBeNull();
    expect(pgErrorCode(Object.assign(new Error("app"), { code: "USERNAME_TAKEN" }))).toBeNull();
  });

  it("does not loop for ever on a circular cause chain", () => {
    const a: { cause?: unknown } = {};
    a.cause = a;

    expect(pgErrorCode(a)).toBeNull();
  });
});

describe("isUniqueViolation", () => {
  it("is true only for 23505", () => {
    expect(isUniqueViolation(new DrizzleQueryError("q", [], driverError("23505")))).toBe(true);
    expect(isUniqueViolation(new DrizzleQueryError("q", [], driverError("23503")))).toBe(false); // foreign key
    expect(isUniqueViolation(new Error("boom"))).toBe(false);
  });
});
