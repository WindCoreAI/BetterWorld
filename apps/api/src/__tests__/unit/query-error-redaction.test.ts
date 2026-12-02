/**
 * A failed query must not carry the values it was run with.
 *
 * The database library reports a failed query as an error whose message is the
 * SQL text followed by every parameter value. Parameters are user data: email
 * addresses at sign-in, password hashes at registration, session tokens,
 * message text, coordinates. An error message travels: into the logs, to the
 * error tracker, into the failed-job record a worker leaves in Redis, and (in
 * development) into the HTTP response.
 *
 * The library is patched (patches/drizzle-orm@*.patch) so the error names each
 * parameter's type instead of its value. This test fails if the patch is lost,
 * for example when the library is upgraded.
 */
import { DrizzleQueryError } from "drizzle-orm/errors";
import pino from "pino";
import { describe, expect, it } from "vitest";

import { pgErrorCode } from "../../lib/db-errors.js";

const EMAIL = "canary.person@example.com";
const HASH = "$2b$12$CANARYcanaryCANARYcanaryCANARYcanaryCANARYcanaryCANARY";
const WHEN = new Date("2026-03-04T05:06:07.000Z");

function failedInsert(): DrizzleQueryError {
  const driverError = Object.assign(new Error('duplicate key value violates unique constraint "humans_email_unique"'), {
    code: "23505",
  });
  return new DrizzleQueryError(
    'insert into "humans" ("email", "password_hash", "created_at", "role", "age") values ($1, $2, $3, $4, $5)',
    [EMAIL, HASH, WHEN, null, 42],
    driverError,
  );
}

/** Everything about an error that could be written somewhere. */
function everythingWritable(err: Error): string {
  const lines: string[] = [];
  const stream = { write: (line: string) => void lines.push(line) };
  const log = pino({ level: "info" }, stream);
  log.error({ err }, "query failed");
  log.error({ error: err.message, stack: err.stack }, "query failed");

  return [
    err.message,
    err.stack ?? "",
    String(err),
    JSON.stringify(err),
    JSON.stringify(err, Object.getOwnPropertyNames(err)),
    JSON.stringify(Object.entries(err)),
    ...lines,
  ].join("\n");
}

describe("failed query errors", () => {
  it("carry no parameter values, wherever the error is written", () => {
    const written = everythingWritable(failedInsert());

    expect(written).not.toContain(EMAIL);
    expect(written).not.toContain("canary.person");
    expect(written).not.toContain(HASH);
    expect(written).not.toContain("CANARYcanary");
    expect(written).not.toContain("2026-03-04");
    expect(written).not.toContain(String(WHEN));
  });

  it("still say which query failed and what kind of values it was given", () => {
    const err = failedInsert();

    expect(err.message).toContain('Failed query: insert into "humans"');
    expect(err.message).toContain("params: <string>,<string>,<Date>,<null>,<number>");
    expect(err.query).toContain('insert into "humans"');
    expect(err.params).toEqual(["<string>", "<string>", "<Date>", "<null>", "<number>"]);
  });

  it("still lead to the database's own error and its code", () => {
    const err = failedInsert();

    expect(pgErrorCode(err)).toBe("23505");
    expect((err.cause as Error).message).toContain("humans_email_unique");
  });

  it("cope with a query that had no parameters", () => {
    const err = new DrizzleQueryError("select 1", [], new Error("connection terminated"));

    expect(err.message).toBe("Failed query: select 1\nparams: ");
    expect(err.params).toEqual([]);
  });
});
