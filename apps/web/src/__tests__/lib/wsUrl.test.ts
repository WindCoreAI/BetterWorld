/**
 * Where the browser looks for live updates.
 *
 * They are served at the API's own address, so the default follows the API's
 * address. It used to be a fixed "ws://localhost:3001", which every deployment
 * except local development had to know to override.
 */
import { describe, expect, it } from "vitest";

import { wsBaseFor } from "../../lib/wsUrl";

describe("wsBaseFor", () => {
  it("follows the API's address, changing only the scheme", () => {
    expect(wsBaseFor("https://api.example.org", undefined)).toBe("wss://api.example.org");
    expect(wsBaseFor("http://localhost:4000", undefined)).toBe("ws://localhost:4000");
    expect(wsBaseFor("https://api.example.org/", undefined)).toBe("wss://api.example.org");
    expect(wsBaseFor("HTTPS://api.example.org", undefined)).toBe("wss://api.example.org");
  });

  it("uses the local API when nothing is configured", () => {
    expect(wsBaseFor(undefined, undefined)).toBe("ws://localhost:4000");
    expect(wsBaseFor("", "")).toBe("ws://localhost:4000");
  });

  it("an explicit address wins, for live updates served somewhere else", () => {
    expect(wsBaseFor("https://api.example.org", "wss://live.example.org")).toBe("wss://live.example.org");
    expect(wsBaseFor("https://api.example.org", "wss://live.example.org/")).toBe("wss://live.example.org");
  });

  it("a blank explicit address counts as not set", () => {
    // The container build passes the setting through even when it is empty.
    expect(wsBaseFor("https://api.example.org", "")).toBe("wss://api.example.org");
    expect(wsBaseFor("https://api.example.org", "  ")).toBe("wss://api.example.org");
  });
});
