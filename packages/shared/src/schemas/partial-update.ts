import { z } from "zod";

/**
 * Schema for a partial update (PATCH body): every field optional, no defaults.
 *
 * Use this instead of `createSchema.partial()`. Since zod 4 a default inside an
 * optional field is applied when the key is absent, so
 * `createSchema.partial().parse({ title })` also returns every defaulted field
 * of the create schema (difficulty "intermediate", maxClaims 1, …) and an update
 * handler that writes the parsed object silently resets them. An update must
 * contain only what the caller sent.
 *
 * Defaults nested deeper (inside array items or nested objects) are kept: they
 * fill in a value the caller did send.
 */
export function partialUpdate<Shape extends z.ZodRawShape>(
  schema: z.ZodObject<Shape>,
): z.ZodObject<{ [K in keyof Shape]: z.ZodOptional<WithoutDefault<Shape[K]>> }> {
  const shape: Record<string, z.ZodType> = {};
  for (const [key, field] of Object.entries(schema.shape)) {
    shape[key] = withoutDefault(field as z.ZodType).optional();
  }
  return z.object(shape) as never;
}

type WithoutDefault<Field> = Field extends z.ZodDefault<infer Inner>
  ? WithoutDefault<Inner>
  : Field extends z.ZodPrefault<infer Inner>
    ? WithoutDefault<Inner>
    : Field;

/** Peel `.default()` / `.prefault()` off a field, looking through optional and nullable wrappers. */
function withoutDefault(field: z.ZodType): z.ZodType {
  if (field instanceof z.ZodDefault || field instanceof z.ZodPrefault) {
    return withoutDefault(field.unwrap() as z.ZodType);
  }
  if (field instanceof z.ZodOptional) {
    return withoutDefault(field.unwrap() as z.ZodType).optional();
  }
  if (field instanceof z.ZodNullable) {
    return withoutDefault(field.unwrap() as z.ZodType).nullable();
  }
  return field;
}

/**
 * True when parsing an absent key through `field` produces a value — i.e. the
 * field would invent data in a partial update. Used by tests to keep update
 * schemas honest.
 */
export function inventsValueWhenAbsent(field: z.ZodType): boolean {
  const result = z.object({ probe: field }).safeParse({});
  return result.success && "probe" in result.data && result.data.probe !== undefined;
}
