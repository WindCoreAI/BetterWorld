#!/usr/bin/env tsx
/* eslint-disable no-console */

/**
 * Bring a database up to date: make sure the extensions the schema needs are
 * there, then apply any migrations that have not run yet. Safe to run again.
 *
 * Works from any directory, so the same command serves local development
 * (`pnpm db:migrate`) and a deployed image:
 *
 *   ./apps/api/node_modules/.bin/tsx packages/db/src/migrate.ts
 */
import path from "node:path";
import { fileURLToPath } from "node:url";

import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";

const DATABASE_URL =
  process.env.DATABASE_URL ??
  "postgresql://betterworld:betterworld_dev@localhost:5432/betterworld";

// Next to this package, wherever the process was started from. (This used to be
// "./drizzle", which only resolved when the working directory was packages/db.)
const MIGRATIONS_FOLDER = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../drizzle");

// The schema uses types and functions from these. Keep in step with scripts/init-db.sql.
const REQUIRED_EXTENSIONS = ["uuid-ossp", "vector", "cube", "earthdistance", "pg_trgm", "postgis"];

/**
 * Create the extensions the migrations depend on. A fresh hosted database does
 * not have them, and without them the first migration fails with an error that
 * does not say why ("type geography does not exist").
 */
async function ensureExtensions(sql: postgres.Sql): Promise<void> {
  const missing: string[] = [];

  for (const name of REQUIRED_EXTENSIONS) {
    try {
      await sql.unsafe(`CREATE EXTENSION IF NOT EXISTS "${name}"`);
    } catch (error) {
      const [installed] = await sql`SELECT 1 FROM pg_extension WHERE extname = ${name}`;
      if (!installed) {
        missing.push(`  ${name}: ${error instanceof Error ? error.message : String(error)}`);
      }
    }
  }

  if (missing.length > 0) {
    throw new Error(
      `These PostgreSQL extensions are required and could not be created:\n${missing.join("\n")}\n` +
        "Install them on the database server (PostGIS and pgvector are separate packages), or ask " +
        "whoever administers the database to run CREATE EXTENSION for each.",
    );
  }
}

async function main() {
  console.log("🔄 Running database migrations...");
  console.log(`📍 Database: ${DATABASE_URL.replace(/:[^:@]+@/, ':****@')}`);

  // Notices ("extension already exists, skipping") are noise here.
  const migrationClient = postgres(DATABASE_URL, { max: 1, onnotice: () => {} });
  const db = drizzle(migrationClient);

  try {
    await ensureExtensions(migrationClient);
    await migrate(db, { migrationsFolder: MIGRATIONS_FOLDER });
    console.log("✅ Migrations completed successfully");
  } catch (error) {
    console.error("❌ Migration failed:", error);
    process.exitCode = 1;
  } finally {
    await migrationClient.end();
  }
}

main();
