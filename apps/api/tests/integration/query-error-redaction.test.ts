/**
 * A query that really fails, on the real driver, must not write the values it
 * was run with.
 *
 * The unit test of the same name checks the error class on its own. This one
 * makes the database refuse a real insert and then looks at what a logger
 * writes for it, which is also what the error tracker and a failed job's
 * record are built from.
 */
import { humans } from "@betterworld/db";
import { and, eq, sql } from "drizzle-orm";
import pino from "pino";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { cleanupTestData, getTestDb, setupTestInfra, teardownTestInfra } from "./helpers.js";
import { isUniqueViolation, pgErrorCode } from "../../src/lib/db-errors.js";

const EMAIL = `canary.person.${Date.now()}@example.com`;
const HASH = "$2b$12$CANARYcanaryCANARYcanaryCANARYcanaryCANARYcanaryCANARY";

function logged(err: unknown): string {
  const lines: string[] = [];
  const log = pino({ level: "info" }, { write: (line: string) => void lines.push(line) });
  log.error({ err }, "Unhandled error");
  log.error({ error: err instanceof Error ? err.message : String(err) }, "Job failed");
  return lines.join("\n");
}

describe("a query the database refuses", () => {
  beforeAll(async () => {
    await setupTestInfra();
  }, 15_000);

  afterAll(async () => {
    await cleanupTestData();
    await teardownTestInfra();
  }, 15_000);

  async function insertPerson() {
    return getTestDb()
      .insert(humans)
      .values({ email: EMAIL, displayName: "Canary Person", passwordHash: HASH, role: "human" })
      .returning({ id: humans.id });
  }

  it("is reported without the email address or password hash it carried", async () => {
    await insertPerson();
    const err = await insertPerson().then(
      () => null,
      (e: unknown) => e as Error,
    );

    expect(err).toBeInstanceOf(Error);
    expect(isUniqueViolation(err)).toBe(true);
    expect(pgErrorCode(err)).toBe("23505");

    const written = [err!.message, err!.stack ?? "", logged(err)].join("\n");

    expect(written).not.toContain(EMAIL);
    expect(written).not.toContain("canary.person");
    expect(written).not.toContain("CANARYcanary");

    // What is written still says what went wrong.
    expect(written).toContain('insert into "humans"');
    expect(written).toContain("<string>");
    expect(written).toContain("duplicate key value violates unique constraint");
  });

  it("is reported without the values even when the driver itself rejects them", async () => {
    // A Date placed raw in a sql fragment is something the driver cannot send
    // (see sql-dates.test.ts), so this fails before the database is asked
    // anything, with the email address already among the parameters.
    const since = new Date("2026-03-04T05:06:07.000Z");
    const err = await getTestDb()
      .select({ id: humans.id })
      .from(humans)
      .where(and(eq(humans.email, EMAIL), sql`${humans.createdAt} >= ${since}`))
      .then(
        () => null,
        (e: unknown) => e as Error,
      );

    expect(err).toBeInstanceOf(Error);
    const written = [err!.message, err!.stack ?? "", logged(err)].join("\n");

    expect(written).not.toContain(EMAIL);
    expect(written).not.toContain("canary.person");
    expect(written).not.toContain("2026-03-04");
    expect(written).not.toContain(String(since));
    expect(written).toContain("params: <string>,<Date>");
  });
});
