/**
 * Launch sign-ups.
 *
 * The form used to tell everyone "You're on the list!" and keep nothing. The
 * rule now: a person is told they are on the list only when their address has
 * been delivered somewhere.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createThrottle, deliverSignup, parseSignup } from "@/lib/waitlist";

describe("reading a submitted form", () => {
  it("accepts an address, with or without a role", () => {
    expect(parseSignup({ email: " nia@example.org ", role: "volunteer" })).toEqual({
      ok: true,
      signup: { email: "nia@example.org", role: "volunteer" },
    });
    expect(parseSignup({ email: "nia@example.org" })).toEqual({
      ok: true,
      signup: { email: "nia@example.org", role: null },
    });
  });

  it("drops a role it does not know rather than passing it on", () => {
    expect(parseSignup({ email: "nia@example.org", role: "admin" })).toEqual({
      ok: true,
      signup: { email: "nia@example.org", role: null },
    });
  });

  it.each(["", "nia", "nia@", "@example.org", "nia@example", "nia @example.org", "a@b.c", `${"x".repeat(250)}@example.org`])(
    "refuses %j as an address",
    (email) => {
      expect(parseSignup({ email })).toEqual({ ok: false, reason: "invalid_email" });
    },
  );

  it.each([null, undefined, "nia@example.org", 7, ["nia@example.org"]])("refuses %j as a form", (body) => {
    expect(parseSignup(body)).toEqual({ ok: false, reason: "invalid_request" });
  });

  it("recognises a form filled in by a script, and keeps nothing from it", () => {
    expect(parseSignup({ email: "nia@example.org", website: "https://spam.example" })).toEqual({
      ok: true,
      signup: null,
    });
  });
});

describe("delivering a sign-up", () => {
  const signup = { email: "nia@example.org", role: "volunteer" as const };
  const at = () => new Date("2026-12-03T10:00:00.000Z");

  it("posts it to the configured address and reports that it arrived", async () => {
    const fetcher = vi.fn(async () => new Response(null, { status: 204 }));

    await expect(deliverSignup(signup, "https://hooks.example.org/x", fetcher, at)).resolves.toBe(true);

    expect(fetcher).toHaveBeenCalledTimes(1);
    const [url, init] = fetcher.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://hooks.example.org/x");
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body as string)).toEqual({
      email: "nia@example.org",
      role: "volunteer",
      source: "betterworld-landing",
      at: "2026-12-03T10:00:00.000Z",
    });
  });

  it("does not claim success when the other side refuses it", async () => {
    const fetcher = vi.fn(async () => new Response("no", { status: 500 }));

    await expect(deliverSignup(signup, "https://hooks.example.org/x", fetcher, at)).resolves.toBe(false);
  });

  it("does not claim success when the other side cannot be reached", async () => {
    const fetcher = vi.fn(async () => {
      throw new TypeError("fetch failed");
    });

    await expect(deliverSignup(signup, "https://hooks.example.org/x", fetcher, at)).resolves.toBe(false);
  });
});

describe("the brake on repeated sign-ups", () => {
  it("lets a few through, then refuses, then lets them through again later", () => {
    let now = 1_000_000;
    const allow = createThrottle(3, 60_000, () => now);

    expect([allow("a"), allow("a"), allow("a")]).toEqual([true, true, true]);
    expect(allow("a")).toBe(false);
    expect(allow("b")).toBe(true); // someone else is not affected

    now += 61_000;
    expect(allow("a")).toBe(true);
  });
});

describe("the sign-up endpoint", () => {
  const post = async (body: unknown, headers: Record<string, string> = {}) => {
    const { POST } = await import("@/app/api/waitlist/route");
    return POST(
      new Request("http://localhost:3002/api/waitlist", {
        method: "POST",
        headers: { "content-type": "application/json", ...headers },
        body: typeof body === "string" ? body : JSON.stringify(body),
      }),
    );
  };

  beforeEach(() => {
    vi.resetModules(); // a fresh brake for each test
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    delete process.env.WAITLIST_WEBHOOK_URL;
  });

  it("says plainly that nothing is being collected when nowhere is configured", async () => {
    const fetcher = vi.fn();
    vi.stubGlobal("fetch", fetcher);

    const res = await post({ email: "nia@example.org" });

    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ ok: false, error: "not_configured" });
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("confirms a sign-up only after it has been delivered", async () => {
    process.env.WAITLIST_WEBHOOK_URL = "https://hooks.example.org/x";
    const fetcher = vi.fn(async () => new Response(null, { status: 200 }));
    vi.stubGlobal("fetch", fetcher);

    const res = await post({ email: "nia@example.org", role: "developer" });

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(res.headers.get("cache-control")).toBe("no-store");
  });

  it("tells the person it did not go through when delivery fails", async () => {
    process.env.WAITLIST_WEBHOOK_URL = "https://hooks.example.org/x";
    vi.stubGlobal("fetch", vi.fn(async () => new Response("down", { status: 503 })));

    const res = await post({ email: "nia@example.org" });

    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({ ok: false, error: "not_delivered" });
  });

  it("refuses a bad address without sending anything on", async () => {
    process.env.WAITLIST_WEBHOOK_URL = "https://hooks.example.org/x";
    const fetcher = vi.fn();
    vi.stubGlobal("fetch", fetcher);

    const res = await post({ email: "not-an-address" });

    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ ok: false, error: "invalid_email" });
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("answers a script's form as if accepted, and sends nothing on", async () => {
    process.env.WAITLIST_WEBHOOK_URL = "https://hooks.example.org/x";
    const fetcher = vi.fn();
    vi.stubGlobal("fetch", fetcher);

    const res = await post({ email: "bot@example.org", website: "https://spam.example" });

    expect(res.status).toBe(200);
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("refuses something that is not a form at all, or far too large to be one", async () => {
    process.env.WAITLIST_WEBHOOK_URL = "https://hooks.example.org/x";
    vi.stubGlobal("fetch", vi.fn());

    expect((await post("{not json")).status).toBe(400);
    expect((await post({ email: "nia@example.org", padding: "x".repeat(5000) })).status).toBe(413);
  });

  it("slows one address that submits over and over", async () => {
    process.env.WAITLIST_WEBHOOK_URL = "https://hooks.example.org/x";
    vi.stubGlobal("fetch", vi.fn(async () => new Response(null, { status: 200 })));
    const from = { "x-forwarded-for": "203.0.113.9" };

    const statuses = [];
    for (let i = 0; i < 6; i++) statuses.push((await post({ email: `nia${i}@example.org` }, from)).status);

    expect(statuses).toEqual([200, 200, 200, 200, 200, 429]);
    // Someone else is still let through.
    expect((await post({ email: "ada@example.org" }, { "x-forwarded-for": "198.51.100.23" })).status).toBe(200);
  });
});
