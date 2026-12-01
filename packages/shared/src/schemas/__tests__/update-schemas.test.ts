/**
 * Partial-update schemas must not invent values.
 *
 * Update schemas were derived from create schemas with `.partial()`, and the
 * create schemas carry defaults (difficulty "intermediate", maxClaims 1,
 * serviceRadius 10 …). From zod 4 on, a default inside an optional field is
 * applied when the key is absent — so `PATCH { title }` parsed to an object
 * that also reset difficulty, max claims, radius and required skills, and the
 * handler wrote those over the stored values. Nothing failed; data was simply
 * overwritten.
 *
 * A PATCH may only contain what the caller sent.
 */
import { describe, expect, it } from "vitest";
import { z } from "zod";

import { ProfileUpdateSchema } from "../human.js";
import { updateMissionSchema } from "../missions.js";
import { inventsValueWhenAbsent, partialUpdate } from "../partial-update.js";

describe("partialUpdate", () => {
  const create = z.object({
    title: z.string().min(3),
    difficulty: z.enum(["beginner", "intermediate"]).default("intermediate"),
    maxClaims: z.number().int().min(1).default(1),
    tags: z.array(z.string()).default([]),
    note: z.string().nullable().default(null),
    radius: z.number().default(5).optional(),
    steps: z.array(z.object({ text: z.string(), optional: z.boolean().default(false) })),
  });
  const update = partialUpdate(create);

  it("documents the trap: plain .partial() applies the create defaults", () => {
    expect(create.partial().parse({ title: "abc" })).toEqual({
      title: "abc",
      difficulty: "intermediate",
      maxClaims: 1,
      tags: [],
      note: null,
      radius: 5,
    });
  });

  it("returns only what was sent", () => {
    expect(update.parse({ title: "abc" })).toEqual({ title: "abc" });
    expect(update.parse({})).toEqual({});
  });

  it("keeps a value that was sent explicitly, including one equal to the default", () => {
    expect(update.parse({ difficulty: "intermediate", maxClaims: 1, tags: [], note: null })).toEqual({
      difficulty: "intermediate",
      maxClaims: 1,
      tags: [],
      note: null,
    });
  });

  it("still validates what was sent", () => {
    expect(update.safeParse({ title: "ab" }).success).toBe(false);
    expect(update.safeParse({ maxClaims: 0 }).success).toBe(false);
    expect(update.safeParse({ difficulty: "impossible" }).success).toBe(false);
  });

  it("keeps defaults nested inside values the caller did send", () => {
    expect(update.parse({ steps: [{ text: "Bring gloves" }] })).toEqual({
      steps: [{ text: "Bring gloves", optional: false }],
    });
  });
});

describe("mission and profile updates", () => {
  it("a mission update contains only the fields that were sent", () => {
    expect(updateMissionSchema.parse({ title: "Clear the storm drain on Maple Street" })).toEqual({
      title: "Clear the storm drain on Maple Street",
    });
    expect(updateMissionSchema.parse({})).toEqual({});
  });

  it("a mission update still validates", () => {
    expect(updateMissionSchema.safeParse({ maxClaims: 0 }).success).toBe(false);
    expect(updateMissionSchema.safeParse({ difficulty: "impossible" }).success).toBe(false);
  });

  it("a profile update contains only the fields that were sent", () => {
    expect(ProfileUpdateSchema.parse({ bio: "I look after the community garden." })).toEqual({
      bio: "I look after the community garden.",
    });
    expect(ProfileUpdateSchema.parse({})).toEqual({});
  });
});

describe("every update schema in this package", () => {
  // Every schema module, loaded eagerly; any exported object schema whose name
  // says it is an update is checked field by field.
  const modules = import.meta.glob<Record<string, unknown>>("../*.ts", { eager: true });
  const updateSchemas = Object.entries(modules).flatMap(([file, exports]) =>
    Object.entries(exports)
      .filter(([name, value]) => /update|patch/i.test(name) && value instanceof z.ZodObject)
      .map(([name, value]) => ({ name: `${file.replace("../", "")} → ${name}`, schema: value as z.ZodObject })),
  );

  it("finds the update schemas", () => {
    expect(updateSchemas.map((s) => s.name)).toEqual(
      expect.arrayContaining([
        "missions.ts → updateMissionSchema",
        "human.ts → ProfileUpdateSchema",
        "problems.ts → updateProblemSchema",
        "solutions.ts → updateSolutionSchema",
        "agents.ts → updateAgentSchema",
      ]),
    );
  });

  it.each(updateSchemas)("$name has no field that appears when it was not sent", ({ schema }) => {
    const inventing = Object.entries(schema.shape)
      .filter(([, field]) => inventsValueWhenAbsent(field as z.ZodType))
      .map(([key]) => key);

    expect(inventing).toEqual([]);
  });
});
