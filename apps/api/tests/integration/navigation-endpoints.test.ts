/**
 * Every address the web app's navigation pages load must exist.
 *
 * Thirteen route groups declare their full paths ("/circles/:id", "/feed", …)
 * and were also mounted under their own name, which put all of them at doubled
 * addresses (/circles/circles, /feed/feed) that nothing called. Nine pages in
 * the navigation got a 404 for everything they loaded, and no test noticed:
 * the unit tests mount each group on its own, at the root.
 *
 * This goes through the real application, so the mount is part of what is
 * tested: public pages answer 200, personal ones 401 without a session and 200
 * with one.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  cleanupTestData,
  createTestHuman,
  getTestApp,
  setupTestInfra,
  teardownTestInfra,
} from "./helpers.js";

const PUBLIC = [
  "/case-studies",
  "/circles",
  "/challenges",
  "/achievements/cooperative",
  "/governance/power-audit",
  "/governance/network-health",
  "/teaching/leaderboard",
];

const SIGNED_IN = [
  "/achievements/cooperative/me",
  "/discover/people",
  "/feed?limit=20",
  "/learning-pathways/me",
  "/teaching/me",
  "/ambassador/me",
  "/mentorships/me",
];

const OPERATOR_ONLY = ["/admin/moderator/eligible", "/admin/case-studies/drafts"];

describe("addresses the navigation pages load", () => {
  const app = getTestApp();
  let personToken: string;
  let operatorToken: string;

  beforeAll(async () => {
    await setupTestInfra();
    personToken = (await createTestHuman({ emailVerified: true })).token;
    operatorToken = (await createTestHuman({ emailVerified: true, role: "admin" })).token;
  }, 15_000);

  afterAll(async () => {
    await cleanupTestData();
    await teardownTestInfra();
  }, 15_000);

  const get = (path: string, token?: string) =>
    app.request(`/api/v1${path}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });

  it.each(PUBLIC)("%s is public", async (path) => {
    const res = await get(path);

    expect(res.status).toBe(200);
    expect(((await res.json()) as { ok: boolean }).ok).toBe(true);
  });

  it.each(SIGNED_IN)("%s needs a session, and works with one", async (path) => {
    expect((await get(path)).status).toBe(401);

    const res = await get(path, personToken);
    expect(res.status).toBe(200);
    expect(((await res.json()) as { ok: boolean }).ok).toBe(true);
  });

  it.each(OPERATOR_ONLY)("%s is for operators only", async (path) => {
    expect((await get(path)).status).toBe(401);
    expect((await get(path, personToken)).status).toBe(403);
    expect((await get(path, operatorToken)).status).toBe(200);
  });

  it("the moderator queue is refused to someone who is not a moderator", async () => {
    expect((await get("/moderator/queue")).status).toBe(401);
    expect((await get("/moderator/queue", personToken)).status).toBe(403);
  });

  it("the old doubled addresses are gone", async () => {
    expect((await get("/feed/feed", personToken)).status).toBe(404);
    // These now read as "/circles/:id" with an id that is not one.
    for (const path of ["/circles/circles", "/case-studies/case-studies", "/challenges/challenges"]) {
      expect((await get(path, personToken)).status, path).toBe(422);
    }
  });

  it.each(["/circles/not-an-id", "/case-studies/not-an-id", "/challenges/not-an-id"])(
    "%s is refused as invalid rather than failing in the database",
    async (path) => {
      const res = await get(path);

      expect(res.status).toBe(422);
      expect(((await res.json()) as { error: { code: string } }).error.code).toBe("VALIDATION_ERROR");
    },
  );
});
