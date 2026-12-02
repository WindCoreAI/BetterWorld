/**
 * Secrets for an installation that was given none.
 *
 * A running platform needs several secrets: the key that signs sign-in
 * tokens, the salt used when an account is deleted, the key that encrypts
 * agent messages, and the key pair that signs heartbeat instructions. Asking
 * someone who only wants to run the platform to invent five values invites
 * the worst outcome, which is the example values from `.env.example` in
 * production.
 *
 * When SECRETS_FILE names a file, the first start creates it with random
 * values that belong to this installation alone, and every start after that
 * loads them from it. A value set in the real environment always wins, so an
 * operator who manages secrets some other way is not affected.
 *
 * The file is created with owner-only permissions. Its values are never
 * logged; only the fact that it was created is.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

import { parse } from "dotenv";

export interface LocalSecretsResult {
  /** The file the secrets live in. */
  file: string;
  /** True when this call created the file. */
  created: boolean;
  /** Names taken from the file because the environment did not set them. */
  applied: string[];
}

/** One random value per secret. Formats match what the readers of each expect. */
export function generateSecrets(): Record<string, string> {
  const { publicKey, privateKey } = crypto.generateKeyPairSync("ed25519");
  const pemBase64 = (pem: string | Buffer) => Buffer.from(pem).toString("base64");

  return {
    // Signs access and refresh tokens (config requires at least 32 characters).
    JWT_SECRET: crypto.randomBytes(48).toString("base64url"),
    // Mixed into the hashes that replace personal data when an account is deleted.
    DELETION_SALT: crypto.randomBytes(32).toString("base64url"),
    // AES-256-GCM key for agent-to-agent messages: exactly 32 bytes, base64.
    MESSAGE_ENCRYPTION_KEY: crypto.randomBytes(32).toString("base64"),
    // Ed25519 pair that signs heartbeat instructions: PEM, base64-encoded.
    BW_HEARTBEAT_PRIVATE_KEY: pemBase64(privateKey.export({ type: "pkcs8", format: "pem" })),
    BW_HEARTBEAT_PUBLIC_KEY: pemBase64(publicKey.export({ type: "spki", format: "pem" })),
  };
}

function render(secrets: Record<string, string>): string {
  const lines = [
    "# Secrets generated for this BetterWorld installation on first start.",
    "# Keep this file: without it every session ends, encrypted messages can no",
    "# longer be read, and agents stop trusting heartbeat instructions.",
    "# Back it up with the database. Do not share it.",
    "",
    ...Object.entries(secrets).map(([name, value]) => `${name}=${value}`),
    "",
  ];
  return lines.join("\n");
}

/**
 * Create the file if it does not exist yet. Two processes starting at the same
 * moment must end up with the same secrets, so the content is written to a
 * temporary file first and then linked into place: linking fails if the name
 * is already taken, and a reader never sees a half-written file.
 */
function createIfAbsent(file: string): boolean {
  if (fs.existsSync(file)) return false;

  fs.mkdirSync(path.dirname(file), { recursive: true });
  const temporary = `${file}.${process.pid}.${crypto.randomBytes(4).toString("hex")}.tmp`;
  fs.writeFileSync(temporary, render(generateSecrets()), { mode: 0o600 });
  try {
    fs.linkSync(temporary, file);
    return true;
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "EEXIST") return false;
    throw err;
  } finally {
    fs.rmSync(temporary, { force: true });
  }
}

const isBlank = (value: string | undefined) => value === undefined || value.trim() === "";

let last: LocalSecretsResult | null = null;

/** What the most recent load did, for the startup log. Null if none was configured. */
export function lastLocalSecrets(): LocalSecretsResult | null {
  return last;
}

/**
 * Load secrets from `file`, creating it first if needed. Returns null when no
 * file is configured, which leaves everything exactly as it was.
 */
export function loadLocalSecrets(
  file: string | undefined,
  env: Record<string, string | undefined> = process.env,
): LocalSecretsResult | null {
  last = null;
  if (isBlank(file)) return null;
  const target = path.resolve(file as string);

  const created = createIfAbsent(target);
  const stored = parse(fs.readFileSync(target));

  const applied: string[] = [];
  for (const [name, value] of Object.entries(stored)) {
    if (isBlank(env[name]) && !isBlank(value)) {
      env[name] = value;
      applied.push(name);
    }
  }

  // The two halves of the signing pair only work together. If the operator
  // supplied one of them, the stored half must not be paired with it.
  const pair = ["BW_HEARTBEAT_PRIVATE_KEY", "BW_HEARTBEAT_PUBLIC_KEY"];
  const fromFile = pair.filter((name) => applied.includes(name));
  if (fromFile.length === 1) {
    delete env[fromFile[0] as string];
    applied.splice(applied.indexOf(fromFile[0] as string), 1);
  }

  last = { file: target, created, applied };
  return last;
}
