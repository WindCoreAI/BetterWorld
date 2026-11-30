/**
 * Request validation that answers in the API's standard error envelope.
 *
 * Use this instead of importing zValidator from @hono/zod-validator. Left to
 * itself that middleware answers a failed validation with the raw ZodError:
 *
 *   { "success": false, "error": { "name": "ZodError", "message": "[ {…}, {…} ]" } }
 *
 * which is not the { ok, error: { code, message }, requestId } shape every
 * other response has — and since zod 4 `message` is the whole issue list as a
 * JSON string, so the sign-up form showed people a block of JSON.
 *
 * The status stays 400, as it has always been for the routes using this.
 */
import { zValidator as baseZValidator } from "@hono/zod-validator";
import type { Context, ValidationTargets } from "hono";
import { z } from "zod";

/** "email: Invalid email format" — the first problem, in words a person can act on. */
function firstProblem(error: z.core.$ZodError): string {
  const issue = error.issues[0];
  if (!issue) return "Invalid request";
  const field = issue.path.join(".");
  return field ? `${field}: ${issue.message}` : issue.message;
}

export function zValidator<Target extends keyof ValidationTargets, Schema extends z.ZodType>(
  target: Target,
  schema: Schema,
) {
  return baseZValidator(target, schema, (result, c) => {
    if (result.success) return;

    const error: z.core.$ZodError = result.error;
    return (c as Context).json(
      {
        ok: false,
        error: {
          code: "VALIDATION_ERROR" as const,
          message: firstProblem(error),
          details: { fields: z.flattenError(error).fieldErrors },
        },
        requestId: (c as Context).get("requestId") as string | undefined,
      },
      400,
    );
  });
}
