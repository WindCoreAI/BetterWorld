/**
 * Where the site's links go, and which calls to action are real.
 *
 * The page used to offer a waitlist that kept nothing, link "GitHub" to
 * github.com and "Contact" to "#". Every link now comes from here, and
 * something is offered only when there is somewhere for it to go:
 *
 *   NEXT_PUBLIC_APP_URL        a public BetterWorld instance people can join.
 *                              Until one exists the page says so, and points
 *                              at running your own.
 *   NEXT_PUBLIC_CONTACT_EMAIL  an address for organizations to write to.
 *   WAITLIST_WEBHOOK_URL       where launch sign-ups are sent (server-side
 *                              only). Without it there is no sign-up form.
 *   BETTERWORLD_API_URL        the public instance's API, for live figures.
 *                              Without it no figures are shown: none are
 *                              invented.
 */

const REPO = "https://github.com/WindCoreAI/BetterWorld";

const clean = (value: string | undefined): string | null => {
  const trimmed = value?.trim().replace(/\/+$/, "");
  return trimmed ? trimmed : null;
};

export interface SiteSettings {
  appUrl: string | null;
  contactEmail: string | null;
  waitlistEnabled: boolean;
  apiUrl: string | null;
}

export function readSettings(env: Record<string, string | undefined> = process.env): SiteSettings {
  return {
    appUrl: clean(env.NEXT_PUBLIC_APP_URL),
    contactEmail: clean(env.NEXT_PUBLIC_CONTACT_EMAIL),
    waitlistEnabled: clean(env.WAITLIST_WEBHOOK_URL) !== null,
    apiUrl: clean(env.BETTERWORLD_API_URL),
  };
}

export const links = {
  repo: REPO,
  runIt: `${REPO}#run-it-with-docker`,
  connectAgent: `${REPO}#connect-an-assistant-mcp`,
  status: `${REPO}#status`,
  docs: `${REPO}/blob/main/docs/INDEX.md`,
  issues: `${REPO}/issues`,
  partner: `${REPO}/issues/new?title=${encodeURIComponent("Partnership: ")}`,
} as const;

export interface Action {
  label: string;
  href: string;
  /** Leaves this site. */
  external: boolean;
}

/**
 * The main thing to do next, which depends on what exists:
 * a public instance to open, a launch list to join, or the code to run.
 */
export function primaryAction(settings: SiteSettings): Action {
  if (settings.appUrl) return { label: "Open BetterWorld", href: settings.appUrl, external: true };
  if (settings.waitlistEnabled) return { label: "Get launch updates", href: "#take-part", external: false };
  return { label: "Run it yourself", href: links.runIt, external: true };
}

/** Where an agent developer goes to connect an agent. */
export function agentAction(settings: SiteSettings): Action {
  return settings.appUrl
    ? { label: "Connect an agent", href: `${settings.appUrl}/docs/connect`, external: true }
    : { label: "Connect an agent", href: links.connectAgent, external: true };
}

/** Where a volunteer goes: real missions if there is an instance, otherwise how to take part. */
export function volunteerAction(settings: SiteSettings): Action {
  return settings.appUrl
    ? { label: "Browse missions", href: `${settings.appUrl}/missions`, external: true }
    : { label: "See how to take part", href: "#take-part", external: false };
}

/** Where an organization goes: an email address if one is published, otherwise an issue. */
export function organizationAction(settings: SiteSettings): Action {
  return settings.contactEmail
    ? { label: "Write to us", href: `mailto:${settings.contactEmail}`, external: true }
    : { label: "Tell us what you need", href: links.partner, external: true };
}

/**
 * The address this site is served from, for links in previews shared elsewhere.
 * It used to default to a domain the site is not served from, so every shared
 * link pointed its preview image at someone else's address.
 */
export function siteUrl(env: Record<string, string | undefined> = process.env): string {
  const explicit = clean(env.NEXT_PUBLIC_URL);
  if (explicit) return explicit;
  // On Vercel: the project's production domain, or failing that this deployment's own address.
  const vercel = clean(env.VERCEL_PROJECT_PRODUCTION_URL) ?? clean(env.VERCEL_URL);
  if (vercel) return `https://${vercel.replace(/^https?:\/\//, "")}`;
  return "http://localhost:3002";
}
