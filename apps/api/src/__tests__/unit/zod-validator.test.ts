/**
 * A failed request validation must come back in the standard error envelope,
 * with a message a person can read — not the validator library's raw error.
 */
import { Hono } from "hono";
import { describe, expect, it } from "vitest";
import { z } from "zod";

import { zValidator } from "../../middleware/zod-validator.js";

const schema = z.object({
  email: z.string().email("Invalid email format"),
  password: z.string().min(8, "Password must be at least 8 characters"),
});

function buildApp() {
  const app = new Hono<{ Variables: { requestId: string } }>();
  app.use("*", async (c, next) => {
    c.set("requestId", "req-123");
    await next();
  });
  app.post("/register", zValidator("json", schema), (c) => {
    const body = c.req.valid("json");
    return c.json({ ok: true, data: { email: body.email } });
  });
  return app;
}

async function post(body: unknown) {
  const res = await buildApp().request("/register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return { status: res.status, json: (await res.json()) as Record<string, unknown> };
}

describe("zValidator", () => {
  it("passes valid input through to the handler, typed", async () => {
    const { status, json } = await post({ email: "a@example.org", password: "long-enough" });

    expect(status).toBe(200);
    expect(json).toEqual({ ok: true, data: { email: "a@example.org" } });
  });

  it("answers invalid input with 400 in the standard envelope", async () => {
    const { status, json } = await post({ email: "not-an-email", password: "short" });

    expect(status).toBe(400);
    expect(json).toEqual({
      ok: false,
      error: {
        code: "VALIDATION_ERROR",
        message: "email: Invalid email format",
        details: {
          fields: {
            email: ["Invalid email format"],
            password: ["Password must be at least 8 characters"],
          },
        },
      },
      requestId: "req-123",
    });
  });

  it("gives a message a person can read, not a serialised error", async () => {
    const { json } = await post({ email: "not-an-email", password: "short" });
    const message = (json.error as { message: string }).message;

    expect(message).not.toContain("{");
    expect(message).not.toContain("ZodError");
    expect(message.length).toBeLessThan(120);
    // the library's own shape must be gone
    expect(json).not.toHaveProperty("success");
  });

  it("names the missing field", async () => {
    const { status, json } = await post({ password: "long-enough" });

    expect(status).toBe(400);
    expect((json.error as { message: string }).message).toMatch(/^email: /);
    expect((json.error as { details: { fields: Record<string, string[]> } }).details.fields).toHaveProperty("email");
  });
});
