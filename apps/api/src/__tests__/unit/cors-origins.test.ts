/**
 * Which web origins the API accepts (FR-028).
 *
 * In production a web origin must use https. The exception is the machine
 * itself: a production build run with Docker on someone's own computer is
 * reached at http://localhost, and before this exception its web app could
 * not make a single request to its own API.
 */
import { describe, expect, it } from "vitest";

import { isLoopbackOrigin, validateOrigins } from "../../middleware/cors.js";

describe("loopback origins", () => {
  it.each(["http://localhost", "http://localhost:3000", "http://127.0.0.1:3000", "http://[::1]:3000"])(
    "%s is the machine itself",
    (origin) => {
      expect(isLoopbackOrigin(origin)).toBe(true);
    },
  );

  it.each([
    "http://localhost.example.org",
    "http://localhost@example.org",
    "http://example.org/localhost",
    "http://127.0.0.1.example.org",
    "http://192.168.1.10:3000",
    "http://0.0.0.0:3000",
    "https://localhost:3000",
    "not a url",
    "",
  ])("%s is not", (origin) => {
    expect(isLoopbackOrigin(origin)).toBe(false);
  });
});

describe("origin validation in production", () => {
  const production = (origins: string[]) => validateOrigins(origins, true);

  it("accepts https origins", () => {
    expect(production(["https://app.example.org", " https://other.example.org "])).toEqual([
      "https://app.example.org",
      "https://other.example.org",
    ]);
  });

  it("accepts a listed loopback origin, so a local production build works", () => {
    expect(production(["http://localhost:3000"])).toEqual(["http://localhost:3000"]);
    expect(production(["http://127.0.0.1:3000"])).toEqual(["http://127.0.0.1:3000"]);
  });

  it("still rejects plain http anywhere else", () => {
    expect(production(["http://app.example.org"])).toEqual([]);
    expect(production(["http://192.168.1.10:3000"])).toEqual([]);
    expect(production(["http://localhost.example.org"])).toEqual([]);
    expect(production(["http://localhost@example.org"])).toEqual([]);
  });

  it("still rejects wildcards and things that are not addresses", () => {
    expect(production(["https://*.example.org", "*"])).toEqual([]);
    expect(production(["https://"])).toEqual([]);
    expect(production(["", "  "])).toEqual([]);
  });
});

describe("origin validation in development", () => {
  it("accepts http origins", () => {
    expect(validateOrigins(["http://localhost:3000", "http://192.168.1.10:3000"], false)).toEqual([
      "http://localhost:3000",
      "http://192.168.1.10:3000",
    ]);
  });
});
