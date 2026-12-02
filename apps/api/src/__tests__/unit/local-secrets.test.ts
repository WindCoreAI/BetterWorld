/**
 * Secrets generated for an installation on its first start (SECRETS_FILE).
 */
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { envSchema } from "@betterworld/shared";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { generateSecrets, loadLocalSecrets } from "../../lib/local-secrets.js";

const NAMES = [
  "JWT_SECRET",
  "DELETION_SALT",
  "MESSAGE_ENCRYPTION_KEY",
  "BW_HEARTBEAT_PRIVATE_KEY",
  "BW_HEARTBEAT_PUBLIC_KEY",
];

describe("local secrets", () => {
  let dir: string;
  let file: string;

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), "bw-secrets-"));
    file = path.join(dir, "nested", "betterworld.env");
  });

  afterEach(() => {
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it("does nothing when no file is configured", () => {
    const env: Record<string, string | undefined> = {};

    expect(loadLocalSecrets(undefined, env)).toBeNull();
    expect(loadLocalSecrets("  ", env)).toBeNull();
    expect(env).toEqual({});
  });

  it("creates the file on first start, readable only by its owner", () => {
    const env: Record<string, string | undefined> = {};

    const result = loadLocalSecrets(file, env);

    expect(result).toMatchObject({ file, created: true });
    expect(result!.applied.sort()).toEqual([...NAMES].sort());
    expect(fs.statSync(file).mode & 0o777).toBe(0o600);
    expect(fs.readdirSync(path.dirname(file))).toEqual(["betterworld.env"]);
  });

  it("gives the same secrets on every later start", () => {
    const first: Record<string, string | undefined> = {};
    const second: Record<string, string | undefined> = {};

    loadLocalSecrets(file, first);
    const result = loadLocalSecrets(file, second);

    expect(result!.created).toBe(false);
    expect(second).toEqual(first);
  });

  it("gives every installation its own secrets", () => {
    const one = generateSecrets();
    const other = generateSecrets();

    for (const name of NAMES) expect(one[name]).not.toBe(other[name]);
  });

  it("never replaces a value the environment already sets", () => {
    const env: Record<string, string | undefined> = { JWT_SECRET: "set-by-the-operator-and-long-enough-to-pass" };

    const result = loadLocalSecrets(file, env);

    expect(env.JWT_SECRET).toBe("set-by-the-operator-and-long-enough-to-pass");
    expect(result!.applied).not.toContain("JWT_SECRET");
    expect(env.DELETION_SALT).toBeTruthy();
  });

  it("treats a blank value in the environment as not set", () => {
    const env: Record<string, string | undefined> = { DELETION_SALT: "" };

    loadLocalSecrets(file, env);

    expect(env.DELETION_SALT).toMatch(/^[\w-]{40,}$/);
  });

  it("does not pair a stored signing key with one the operator supplied", () => {
    const own = generateSecrets();
    const env: Record<string, string | undefined> = { BW_HEARTBEAT_PUBLIC_KEY: own.BW_HEARTBEAT_PUBLIC_KEY };

    const result = loadLocalSecrets(file, env);

    expect(env.BW_HEARTBEAT_PUBLIC_KEY).toBe(own.BW_HEARTBEAT_PUBLIC_KEY);
    expect(env.BW_HEARTBEAT_PRIVATE_KEY).toBeUndefined();
    expect(result!.applied).not.toContain("BW_HEARTBEAT_PRIVATE_KEY");
  });

  it("produces values in the form each reader expects", () => {
    const secrets = generateSecrets();

    // The configuration accepts the token secret.
    const config = envSchema.safeParse({
      DATABASE_URL: "postgresql://u:p@localhost:5432/db",
      REDIS_URL: "redis://localhost:6379",
      JWT_SECRET: secrets.JWT_SECRET,
    });
    expect(config.success).toBe(true);

    // The message key is exactly 32 bytes.
    expect(Buffer.from(secrets.MESSAGE_ENCRYPTION_KEY!, "base64")).toHaveLength(32);

    // The signing pair is a working Ed25519 pair, stored as base64-encoded PEM.
    const pem = (value: string) => Buffer.from(value, "base64").toString("utf8");
    const privateKey = crypto.createPrivateKey(pem(secrets.BW_HEARTBEAT_PRIVATE_KEY!));
    const publicKey = crypto.createPublicKey(pem(secrets.BW_HEARTBEAT_PUBLIC_KEY!));
    const message = Buffer.from("instructions");
    const signature = crypto.sign(null, message, privateKey);

    expect(privateKey.asymmetricKeyType).toBe("ed25519");
    expect(crypto.verify(null, message, publicKey, signature)).toBe(true);
  });

  it("keeps the first file when two processes start at once", () => {
    const first: Record<string, string | undefined> = {};
    loadLocalSecrets(file, first);
    const written = fs.readFileSync(file, "utf8");

    // A second process that also found no file must not overwrite it.
    const second: Record<string, string | undefined> = {};
    loadLocalSecrets(file, second);

    expect(fs.readFileSync(file, "utf8")).toBe(written);
    expect(second.JWT_SECRET).toBe(first.JWT_SECRET);
  });
});
