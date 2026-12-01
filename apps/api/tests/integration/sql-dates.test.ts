/**
 * Dates in hand-written SQL fragments.
 *
 * With this driver, a JavaScript Date placed directly in a `sql` template is
 * not converted, and the query fails ("The "string" argument must be of type
 * string … Received an instance of Date"). The query builder's operators
 * (gte, lt, …) convert it and work.
 *
 * Nine queries were written the failing way: the personal feed, the hourly
 * economic-health snapshot, the weekly rate adjustment, evidence reviewer
 * assignment, the circle posting limit and others. Each sat behind something
 * else that was broken or only ran on a schedule, so none had ever been seen
 * to fail. These tests run the real code against a real database.
 */
import { feedEvents } from "@betterworld/db";
import { gte, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  cleanupTestData,
  createTestHuman,
  getTestApp,
  getTestDb,
  registerTestAgent,
  setupTestInfra,
  teardownTestInfra,
} from "./helpers.js";
import { computeSnapshot } from "../../src/services/economic-health.service.js";
import { FeedScoringService } from "../../src/services/feed-scoring.js";
import { calculateFaucetSinkRatio } from "../../src/services/rate-adjustment.service.js";

describe("dates in SQL", () => {
  const app = getTestApp();

  beforeAll(async () => {
    await setupTestInfra();
  }, 15_000);

  afterAll(async () => {
    await cleanupTestData();
    await teardownTestInfra();
  }, 15_000);

  it("documents the trap: a raw Date in a sql fragment is rejected, the operator form works", async () => {
    const db = getTestDb();
    const since = new Date(Date.now() - 24 * 3600 * 1000);

    await expect(
      db.select({ id: feedEvents.id }).from(feedEvents).where(sql`${feedEvents.createdAt} >= ${since}`),
    ).rejects.toThrow();

    await expect(
      db.select({ id: feedEvents.id }).from(feedEvents).where(gte(feedEvents.createdAt, since)),
    ).resolves.toEqual([]);
  });

  it("the personal feed loads", async () => {
    const { humanToken } = await registerTestAgent(app);

    const res = await app.request("/api/v1/feed?limit=20", { headers: { Authorization: `Bearer ${humanToken}` } });

    expect(res.status).toBe(200);
    expect(((await res.json()) as { ok: boolean; data: { items: unknown[] } }).data.items).toEqual([]);
  });

  it("the scored feed can be paged by date, and old events pruned", async () => {
    const { human } = await createTestHuman({ emailVerified: true });
    const feed = new FeedScoringService(getTestDb());

    await expect(feed.getPersonalizedFeed(human.id, 10, new Date())).resolves.toEqual([]);
    await expect(feed.pruneOldEvents()).resolves.toHaveProperty("deleted");
  });

  it("the economic health snapshot can be computed (hourly job)", async () => {
    const snapshot = await computeSnapshot(getTestDb());

    expect(snapshot).toBeTypeOf("object");
  });

  it("the faucet/sink ratio can be calculated (weekly rate adjustment)", async () => {
    await expect(calculateFaucetSinkRatio(getTestDb(), 7)).resolves.toBeTypeOf("number");
  });

  it("the operator's spot-check list can be continued from a date cursor", async () => {
    const { token } = await createTestHuman({ emailVerified: true, role: "admin" });

    const res = await app.request(
      `/api/v1/admin/shadow/spot-checks/disagreements?cursor=${encodeURIComponent(new Date().toISOString())}`,
      { headers: { Authorization: `Bearer ${token}` } },
    );

    expect(res.status).toBe(200);
  });
});
