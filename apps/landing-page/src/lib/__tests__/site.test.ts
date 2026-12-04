/**
 * What the page offers a visitor, and where its links go.
 *
 * The page once offered a waitlist that kept nothing and linked "GitHub" to
 * github.com and "Contact" to "#". These tests pin the rule that replaced
 * that: something is offered only when there is somewhere for it to go.
 */
import fs from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import {
  agentAction,
  links,
  organizationAction,
  primaryAction,
  readSettings,
  siteUrl,
  volunteerAction,
} from "@/lib/site";

const nothing = readSettings({});

describe("settings", () => {
  it("with nothing configured, nothing is claimed to exist", () => {
    expect(nothing).toEqual({ appUrl: null, contactEmail: null, waitlistEnabled: false, apiUrl: null });
  });

  it("a blank setting counts as not set", () => {
    const settings = readSettings({
      NEXT_PUBLIC_APP_URL: "  ",
      NEXT_PUBLIC_CONTACT_EMAIL: "",
      WAITLIST_WEBHOOK_URL: " ",
      BETTERWORLD_API_URL: "",
    });

    expect(settings).toEqual(nothing);
  });

  it("addresses are tidied, so links built from them do not double a slash", () => {
    const settings = readSettings({ NEXT_PUBLIC_APP_URL: " https://app.example.org/ " });

    expect(settings.appUrl).toBe("https://app.example.org");
    expect(volunteerAction(settings).href).toBe("https://app.example.org/missions");
  });
});

describe("the main action", () => {
  it("before there is anything to join, it is to run the code", () => {
    expect(primaryAction(nothing)).toEqual({ label: "Run it yourself", href: links.runIt, external: true });
  });

  it("with sign-ups being collected, it is to leave an address", () => {
    const settings = readSettings({ WAITLIST_WEBHOOK_URL: "https://hooks.example.org/x" });

    expect(primaryAction(settings)).toEqual({ label: "Get launch updates", href: "#take-part", external: false });
  });

  it("once a public instance exists, it is to open it, whatever else is configured", () => {
    const settings = readSettings({
      NEXT_PUBLIC_APP_URL: "https://app.example.org",
      WAITLIST_WEBHOOK_URL: "https://hooks.example.org/x",
    });

    expect(primaryAction(settings)).toEqual({ label: "Open BetterWorld", href: "https://app.example.org", external: true });
  });
});

describe("what each kind of visitor is offered", () => {
  const live = readSettings({ NEXT_PUBLIC_APP_URL: "https://app.example.org" });

  it("a volunteer is not sent to missions that do not exist", () => {
    expect(volunteerAction(nothing).href).toBe("#take-part");
    expect(volunteerAction(live).href).toBe("https://app.example.org/missions");
  });

  it("an agent developer always has somewhere real to go", () => {
    expect(agentAction(nothing).href).toBe(links.connectAgent);
    expect(agentAction(live).href).toBe("https://app.example.org/docs/connect");
  });

  it("an organization gets an email address only if one is published", () => {
    expect(organizationAction(nothing).href).toBe(links.partner);
    expect(organizationAction(readSettings({ NEXT_PUBLIC_CONTACT_EMAIL: "hello@example.org" })).href).toBe(
      "mailto:hello@example.org",
    );
  });
});

describe("the site's own address", () => {
  it("is the one it is configured with", () => {
    expect(siteUrl({ NEXT_PUBLIC_URL: "https://betterworld.example/" })).toBe("https://betterworld.example");
  });

  it("otherwise is the one the host says it is served from", () => {
    expect(siteUrl({ VERCEL_PROJECT_PRODUCTION_URL: "better-world.vercel.app" })).toBe("https://better-world.vercel.app");
    expect(siteUrl({ VERCEL_URL: "better-world-abc123.vercel.app" })).toBe("https://better-world-abc123.vercel.app");
    // The production domain wins over one deployment's own address.
    expect(
      siteUrl({ VERCEL_PROJECT_PRODUCTION_URL: "better-world.vercel.app", VERCEL_URL: "better-world-abc123.vercel.app" }),
    ).toBe("https://better-world.vercel.app");
  });

  it("is never a domain the site is not served from", () => {
    // It used to fall back to a fixed domain, so shared links pointed their
    // preview image at someone else's address.
    expect(siteUrl({})).toBe("http://localhost:3002");
  });
});

describe("links", () => {
  it("every fixed link is a full address on the project's repository", () => {
    for (const href of Object.values(links)) {
      expect(href).toMatch(/^https:\/\/github\.com\/WindCoreAI\/BetterWorld(\/|#|$)/);
    }
  });

  it("no component links to nowhere or to another site's front page", () => {
    const dir = path.resolve(__dirname, "../../components");
    const sources = fs
      .readdirSync(dir)
      .filter((file) => file.endsWith(".tsx"))
      .map((file) => [file, fs.readFileSync(path.join(dir, file), "utf8")] as const);

    expect(sources.length).toBeGreaterThan(8);
    for (const [file, source] of sources) {
      expect(source, file).not.toMatch(/href="#"/);
      expect(source, file).not.toMatch(/href="https:\/\/(github\.com|discord\.gg|x\.com|twitter\.com)\/?"/);
    }
  });
});
