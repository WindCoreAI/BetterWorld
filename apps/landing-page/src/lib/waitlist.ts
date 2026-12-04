/**
 * Launch sign-ups: checking what came in, and sending it on.
 *
 * The form on this page used to answer "You're on the list!" to everyone and
 * keep nothing: the address a person typed went nowhere. A sign-up is now
 * confirmed only after it has been delivered to the place the site's owner
 * chose (WAITLIST_WEBHOOK_URL), and when no such place is configured the page
 * has no form at all.
 */

export const ROLES = ["developer", "volunteer", "organization"] as const;
export type Role = (typeof ROLES)[number];

export interface Signup {
  email: string;
  role: Role | null;
}

export type Parsed =
  | { ok: true; signup: Signup }
  | { ok: false; reason: "invalid_email" | "invalid_request" }
  /** A form filled in by a script. Answered as if accepted, and dropped. */
  | { ok: true; signup: null };

// Deliberately simple: one "@", something on each side, a dot in the domain.
// Whether the address exists is found out by writing to it.
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/**
 * Read a submitted form. `website` is a field no person sees; anything in it
 * means a script filled the form in.
 */
export function parseSignup(body: unknown): Parsed {
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    return { ok: false, reason: "invalid_request" };
  }
  const { email, role, website } = body as Record<string, unknown>;

  if (typeof website === "string" && website.trim() !== "") return { ok: true, signup: null };

  if (typeof email !== "string") return { ok: false, reason: "invalid_email" };
  const address = email.trim();
  if (address.length > 254 || !EMAIL.test(address)) return { ok: false, reason: "invalid_email" };

  const chosen = typeof role === "string" && (ROLES as readonly string[]).includes(role) ? (role as Role) : null;
  return { ok: true, signup: { email: address, role: chosen } };
}

type Fetcher = (input: string, init?: RequestInit) => Promise<Response>;

/**
 * Hand a sign-up to the configured webhook. True only if it was accepted:
 * the person is told they are on the list only when they are.
 */
export async function deliverSignup(
  signup: Signup,
  webhookUrl: string,
  fetcher: Fetcher = fetch,
  now: () => Date = () => new Date(),
): Promise<boolean> {
  try {
    const response = await fetcher(webhookUrl, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        email: signup.email,
        role: signup.role,
        source: "betterworld-landing",
        at: now().toISOString(),
      }),
      signal: AbortSignal.timeout(8000),
    });
    return response.ok;
  } catch {
    return false;
  }
}

/**
 * A small brake on one address submitting over and over. It lives in this
 * process's memory, so on a platform that runs many short-lived copies of the
 * site it slows a flood rather than stopping one; the webhook's owner should
 * expect some junk.
 */
export function createThrottle(limit: number, windowMs: number, now: () => number = Date.now) {
  const seen = new Map<string, number[]>();

  return function allow(key: string): boolean {
    const cutoff = now() - windowMs;
    const recent = (seen.get(key) ?? []).filter((time) => time > cutoff);
    if (recent.length >= limit) {
      seen.set(key, recent);
      return false;
    }
    recent.push(now());
    seen.set(key, recent);

    // Keep the map from growing without bound.
    if (seen.size > 5000) {
      for (const [other, times] of seen) {
        if (times.every((time) => time <= cutoff)) seen.delete(other);
      }
    }
    return true;
  };
}
