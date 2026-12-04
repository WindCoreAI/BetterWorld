import { createThrottle, deliverSignup, parseSignup } from "@/lib/waitlist";

// Five sign-ups a minute from one address is more than any person needs.
const allow = createThrottle(5, 60_000);

const json = (status: number, body: Record<string, unknown>) =>
  Response.json(body, { status, headers: { "cache-control": "no-store" } });

/**
 * The address the hosting platform says the request came from. This header is
 * set by the platform in front of the site (Vercel overwrites it), which is the
 * only reason it is believed here.
 */
function clientAddress(request: Request): string {
  return request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
}

export async function POST(request: Request): Promise<Response> {
  const webhookUrl = process.env.WAITLIST_WEBHOOK_URL?.trim();
  if (!webhookUrl) {
    return json(503, { ok: false, error: "not_configured" });
  }

  if (!allow(clientAddress(request))) {
    return json(429, { ok: false, error: "too_many" });
  }

  // A sign-up is a few dozen bytes. Refuse anything large before reading it.
  const declared = Number(request.headers.get("content-length") ?? "0");
  if (declared > 2048) return json(413, { ok: false, error: "too_large" });

  let body: unknown;
  try {
    const text = await request.text();
    if (text.length > 2048) return json(413, { ok: false, error: "too_large" });
    body = JSON.parse(text);
  } catch {
    return json(400, { ok: false, error: "invalid_request" });
  }

  const parsed = parseSignup(body);
  if (!parsed.ok) return json(400, { ok: false, error: parsed.reason });
  // Filled in by a script: say yes and keep nothing.
  if (parsed.signup === null) return json(200, { ok: true });

  const delivered = await deliverSignup(parsed.signup, webhookUrl);
  return delivered ? json(200, { ok: true }) : json(502, { ok: false, error: "not_delivered" });
}
