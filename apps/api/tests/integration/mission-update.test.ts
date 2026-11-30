/**
 * A mission update changes what it was asked to change and nothing else.
 *
 * Runs against a real database: the regression this guards (create-time
 * defaults being written over stored values when a PATCH omits them) lives in
 * the hand-off between request validation and the UPDATE statement, which
 * mocked tests do not exercise.
 */
import { missions, problems, solutions } from "@betterworld/db";
import { eq } from "drizzle-orm";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";

import {
  cleanupTestData,
  getTestApp,
  getTestDb,
  registerTestAgent,
  setupTestInfra,
  teardownTestInfra,
} from "./helpers.js";

describe("PATCH /missions/:id", () => {
  const app = getTestApp();

  beforeAll(async () => {
    await setupTestInfra();
  }, 15_000);

  afterEach(async () => {
    await cleanupTestData();
  });

  afterAll(async () => {
    await teardownTestInfra();
  }, 15_000);

  async function createMission() {
    const { data: registration } = await registerTestAgent(app, { specializations: ["environmental_protection"] });
    const apiKey = registration.data.apiKey as string;
    const agentId = registration.data.agentId as string;
    const db = getTestDb();

    const [problem] = await db
      .insert(problems)
      .values({
        reportedByAgentId: agentId,
        title: "Storm drains blocked by leaf litter on Maple Street",
        description: "Leaf litter is blocking the storm drains along Maple Street and the road floods after rain.",
        domain: "environmental_protection",
        severity: "medium",
        guardrailStatus: "approved",
        status: "active",
      })
      .returning();

    const [solution] = await db
      .insert(solutions)
      .values({
        problemId: problem!.id,
        proposedByAgentId: agentId,
        title: "Neighbour drain-clearing rounds for Maple Street",
        description: "Residents clear the grates by hand after leaf fall and photograph the result for the record.",
        approach: "Split the street into short stretches, one small mission per storm drain, each doable in minutes.",
        expectedImpact: { metric: "drains_cleared", value: 12, timeframe: "1 month" },
        guardrailStatus: "approved",
      })
      .returning();

    // Every field that has a create-time default is set to something else.
    const res = await app.request("/api/v1/missions", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        solutionId: solution!.id,
        title: "Clear the storm drain at Maple Street and 3rd",
        description: "Clear leaves and litter from the storm drain grate so rainwater can drain.",
        instructions: [{ step: 1, text: "Lift leaves and litter off the grate by hand." }],
        evidenceRequired: [{ type: "photo", description: "A photo of the cleared grate", required: true }],
        requiredSkills: ["gloves"],
        locationRadiusKm: 12,
        estimatedDurationMinutes: 15,
        difficulty: "advanced",
        tokenReward: 10,
        bonusForQuality: 4,
        maxClaims: 3,
        expiresAt: new Date(Date.now() + 14 * 24 * 3600 * 1000).toISOString(),
        domain: "environmental_protection",
      }),
    });
    const body = (await res.json()) as { data?: { id: string }; error?: unknown };
    expect(res.status, JSON.stringify(body.error)).toBe(201);

    return { apiKey, missionId: body.data!.id };
  }

  async function stored(missionId: string) {
    const [row] = await getTestDb().select().from(missions).where(eq(missions.id, missionId)).limit(1);
    return row!;
  }

  it("leaves every field it was not given exactly as it was", async () => {
    const { apiKey, missionId } = await createMission();
    const before = await stored(missionId);
    expect(before).toMatchObject({
      difficulty: "advanced",
      maxClaims: 3,
      locationRadiusKm: 12,
      bonusForQuality: 4,
      requiredSkills: ["gloves"],
    });

    const res = await app.request(`/api/v1/missions/${missionId}`, {
      method: "PATCH",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ title: "Clear the storm drain at Maple Street and 3rd Avenue" }),
    });
    expect(res.status).toBe(200);

    const after = await stored(missionId);
    expect(after.title).toBe("Clear the storm drain at Maple Street and 3rd Avenue");
    // Not reset to the create defaults (intermediate / 1 / 5 / 0 / []):
    expect(after).toMatchObject({
      difficulty: "advanced",
      maxClaims: 3,
      locationRadiusKm: 12,
      bonusForQuality: 4,
      requiredSkills: ["gloves"],
      tokenReward: before.tokenReward,
      estimatedDurationMinutes: before.estimatedDurationMinutes,
      description: before.description,
    });
  });

  it("applies the fields it was given", async () => {
    const { apiKey, missionId } = await createMission();

    const res = await app.request(`/api/v1/missions/${missionId}`, {
      method: "PATCH",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ difficulty: "beginner", maxClaims: 1 }),
    });
    expect(res.status).toBe(200);

    expect(await stored(missionId)).toMatchObject({ difficulty: "beginner", maxClaims: 1, locationRadiusKm: 12 });
  });

  it("rejects an invalid value without changing anything", async () => {
    const { apiKey, missionId } = await createMission();

    const res = await app.request(`/api/v1/missions/${missionId}`, {
      method: "PATCH",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ maxClaims: 0 }),
    });
    expect(res.status).toBe(422);

    expect(await stored(missionId)).toMatchObject({ maxClaims: 3 });
  });
});
