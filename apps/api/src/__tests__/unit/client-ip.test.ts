/**
 * Which client a request came from.
 *
 * Every per-address limit depends on this. The two ways to get it wrong are
 * believing a header the client wrote (then no limit applies to anyone who
 * knows) and believing only the connection behind a proxy (then the whole site
 * shares one allowance).
 */
import { describe, expect, it } from "vitest";

import { normalizeIp, parseTrustedProxies, resolveClientIp } from "../../lib/client-ip.js";

const PUBLIC_CLIENT = "203.0.113.9";
const OTHER_CLIENT = "198.51.100.23";

describe("with nothing configured (proxies are the private networks)", () => {
  const trust = parseTrustedProxies(undefined);
  const from = (peer: string, forwardedFor?: string, realIp?: string) =>
    resolveClientIp({ peer, forwardedFor, realIp }, trust).ip;

  it("a client that connects directly is the address it connected from", () => {
    expect(from(PUBLIC_CLIENT)).toBe(PUBLIC_CLIENT);
  });

  it("a client that connects directly cannot rename itself with a header", () => {
    expect(from(PUBLIC_CLIENT, "1.1.1.1")).toBe(PUBLIC_CLIENT);
    expect(from(PUBLIC_CLIENT, undefined, "1.1.1.1")).toBe(PUBLIC_CLIENT);
    expect(from(PUBLIC_CLIENT, "1.1.1.1, 2.2.2.2", "3.3.3.3")).toBe(PUBLIC_CLIENT);
  });

  it("behind a proxy on the same host or in a container network, the client is who the proxy says", () => {
    expect(from("172.18.0.1", PUBLIC_CLIENT)).toBe(PUBLIC_CLIENT);
    expect(from("127.0.0.1", PUBLIC_CLIENT)).toBe(PUBLIC_CLIENT);
    expect(from("10.4.2.1", OTHER_CLIENT)).toBe(OTHER_CLIENT);
    expect(from("::1", PUBLIC_CLIENT)).toBe(PUBLIC_CLIENT);
    expect(from("fd12:3456::1", PUBLIC_CLIENT)).toBe(PUBLIC_CLIENT);
  });

  it("what the client wrote at the start of the list is never reached", () => {
    // The client sent "X-Forwarded-For: 1.1.1.1"; the proxy appended the real address.
    expect(from("172.18.0.1", `1.1.1.1, ${PUBLIC_CLIENT}`)).toBe(PUBLIC_CLIENT);
  });

  it("through two proxies, the client is the last address that is not a proxy", () => {
    expect(from("10.0.0.6", `${PUBLIC_CLIENT}, 10.0.0.5`)).toBe(PUBLIC_CLIENT);
    expect(from("10.0.0.6", `1.1.1.1, ${PUBLIC_CLIENT}, 10.0.0.5`)).toBe(PUBLIC_CLIENT);
  });

  it("inside a private network, the client is what the nearest proxy saw", () => {
    expect(from("192.168.1.2", "192.168.1.50")).toBe("192.168.1.50");
  });

  it("a proxy that sets only X-Real-IP is believed for that", () => {
    expect(from("172.18.0.1", undefined, PUBLIC_CLIENT)).toBe(PUBLIC_CLIENT);
  });

  it("X-Forwarded-For wins over X-Real-IP, which not every proxy overwrites", () => {
    expect(from("172.18.0.1", PUBLIC_CLIENT, "1.1.1.1")).toBe(PUBLIC_CLIENT);
  });

  it("a proxy that reports nothing usable counts as the client itself", () => {
    expect(from("172.18.0.1")).toBe("172.18.0.1");
    expect(from("172.18.0.1", "not-an-address, also not")).toBe("172.18.0.1");
  });

  it("two visitors behind the same proxy are two clients", () => {
    expect(from("172.18.0.1", PUBLIC_CLIENT)).not.toBe(from("172.18.0.1", OTHER_CLIENT));
  });
});

describe("with proxies listed", () => {
  const trust = parseTrustedProxies("172.18.0.1, 10.0.0.0/8, 2001:db8:1::/48");
  const resolve = (peer: string, forwardedFor?: string, realIp?: string) =>
    resolveClientIp({ peer, forwardedFor, realIp }, trust);

  it("only the listed addresses and ranges are believed", () => {
    expect(resolve("172.18.0.1", PUBLIC_CLIENT).ip).toBe(PUBLIC_CLIENT);
    expect(resolve("10.200.3.4", PUBLIC_CLIENT).ip).toBe(PUBLIC_CLIENT);
    expect(resolve("2001:db8:1::7", PUBLIC_CLIENT).ip).toBe(PUBLIC_CLIENT);

    expect(resolve("172.18.0.2", PUBLIC_CLIENT).ip).toBe("172.18.0.2");
    expect(resolve("192.168.1.2", PUBLIC_CLIENT).ip).toBe("192.168.1.2");
    expect(resolve(OTHER_CLIENT, PUBLIC_CLIENT).ip).toBe(OTHER_CLIENT);
  });

  it("listed proxies are skipped when reading the list", () => {
    expect(resolve("172.18.0.1", `${PUBLIC_CLIENT}, 10.0.0.5`).ip).toBe(PUBLIC_CLIENT);
  });

  it("points out a proxy that was left off the list", () => {
    // A private address that forwards for others, but is not listed: its
    // visitors would all share one allowance, and nothing else would say why.
    expect(resolve("172.18.0.2", PUBLIC_CLIENT).unlistedProxy).toBe("172.18.0.2");
    expect(resolve("192.168.1.2", undefined, PUBLIC_CLIENT).unlistedProxy).toBe("192.168.1.2");
  });

  it("does not mistake an ordinary client for a proxy", () => {
    expect(resolve(OTHER_CLIENT, PUBLIC_CLIENT).unlistedProxy).toBeUndefined(); // public: its headers are its own
    expect(resolve("172.18.0.2").unlistedProxy).toBeUndefined(); // private, but forwards nothing
    expect(resolve("172.18.0.1", PUBLIC_CLIENT).unlistedProxy).toBeUndefined(); // listed
  });
});

describe("with TRUSTED_PROXIES=none", () => {
  const trust = parseTrustedProxies("none");

  it("no header is ever used", () => {
    expect(resolveClientIp({ peer: "172.18.0.1", forwardedFor: PUBLIC_CLIENT }, trust)).toEqual({ ip: "172.18.0.1" });
    expect(resolveClientIp({ peer: "127.0.0.1", realIp: PUBLIC_CLIENT }, trust)).toEqual({ ip: "127.0.0.1" });
  });
});

describe("with no connection to look at", () => {
  it("headers alone are not believed", () => {
    const trust = parseTrustedProxies(undefined);

    expect(resolveClientIp({ peer: undefined, forwardedFor: PUBLIC_CLIENT, realIp: PUBLIC_CLIENT }, trust).ip).toBe(
      "unknown",
    );
    expect(resolveClientIp({ peer: "", realIp: PUBLIC_CLIENT }, trust).ip).toBe("unknown");
  });
});

describe("reading TRUSTED_PROXIES", () => {
  it("treats empty and blank as not set", () => {
    expect(parseTrustedProxies("").mode).toBe("private-networks");
    expect(parseTrustedProxies(" , ").mode).toBe("private-networks");
  });

  it("reports entries it cannot understand instead of guessing", () => {
    const trust = parseTrustedProxies("10.0.0.0/8, proxy.internal, 10.0.0.0/40, 1.2.3.4/x, 1.2.3/24, 10.0.0.1/8/8");

    expect(trust.mode).toBe("listed");
    expect(trust.invalid).toEqual(["proxy.internal", "10.0.0.0/40", "1.2.3.4/x", "1.2.3/24", "10.0.0.1/8/8"]);
    expect(trust.isProxy("10.9.9.9")).toBe(true);
    expect(trust.isProxy("1.2.3.4")).toBe(false);
  });

  it("a list with nothing valid in it trusts nothing, rather than falling back to everything private", () => {
    const trust = parseTrustedProxies("proxy.internal");

    expect(trust.mode).toBe("listed");
    expect(trust.isProxy("10.0.0.1")).toBe(false);
    expect(trust.isProxy("127.0.0.1")).toBe(false);
  });

  it("does not treat an Internet address as private", () => {
    const trust = parseTrustedProxies(undefined);

    for (const ip of [PUBLIC_CLIENT, "8.8.8.8", "172.32.0.1", "192.169.0.1", "11.0.0.1", "2001:db8::1"]) {
      expect(trust.isProxy(ip), ip).toBe(false);
    }
    for (const ip of ["10.0.0.1", "172.16.0.1", "172.31.255.254", "192.168.0.1", "127.0.0.1", "100.64.0.1", "::1"]) {
      expect(trust.isProxy(ip), ip).toBe(true);
    }
  });
});

describe("address forms", () => {
  it.each([
    ["203.0.113.9", "203.0.113.9"],
    [" 203.0.113.9 ", "203.0.113.9"],
    ["::ffff:203.0.113.9", "203.0.113.9"],
    ["203.0.113.9:4431", "203.0.113.9"],
    ["[2001:db8::1]:4431", "2001:db8::1"],
    ["[2001:db8::1]", "2001:db8::1"],
    ["2001:db8::1", "2001:db8::1"],
  ])("%s is read as %s", (given, expected) => {
    expect(normalizeIp(given)).toBe(expected);
  });

  it.each(["", "unknown", "not-an-address", "999.1.1.1", "1.2.3", "localhost", "<script>"])(
    "%s is not an address",
    (given) => {
      expect(normalizeIp(given)).toBe("");
    },
  );

  it("a connection reported in IPv6 form is recognised as the same proxy", () => {
    const trust = parseTrustedProxies(undefined);

    expect(resolveClientIp({ peer: "::ffff:172.18.0.1", forwardedFor: PUBLIC_CLIENT }, trust).ip).toBe(PUBLIC_CLIENT);
  });
});
