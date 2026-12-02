import "./lib/load-env.js";
import { isAiConfigured, loadConfig } from "@betterworld/shared";
import { serve } from "@hono/node-server";

import { createApp } from "./app.js";
import { initDb, initRedis } from "./lib/container.js";
import { lastLocalSecrets } from "./lib/local-secrets.js";
import { checkStorage } from "./lib/storage.js";
import { logger } from "./middleware/logger.js";
import { attachWebSocket, startWsServer } from "./ws/server.js";

// Load and validate environment variables (fails fast on missing/invalid vars)
const config = loadConfig();

function isLocalAddress(url: string): boolean {
  try {
    return ["localhost", "127.0.0.1", "[::1]", "0.0.0.0"].includes(new URL(url).hostname);
  } catch {
    return false;
  }
}

const port = config.API_PORT;
const databaseUrl = config.DATABASE_URL;
const redisUrl = config.REDIS_URL;

// Initialize infrastructure connections
try {
  initDb(databaseUrl);
} catch (err) {
  logger.warn(
    { error: err instanceof Error ? err.message : "Unknown error" },
    "Failed to connect to database",
  );
}

try {
  initRedis(redisUrl);
} catch (err) {
  logger.warn(
    { error: err instanceof Error ? err.message : "Unknown error" },
    "Failed to connect to Redis",
  );
}

const app = createApp();

const server = serve({ fetch: app.fetch, port }, (info) => {
  logger.info({ port: info.port }, "BetterWorld API started");
});

// Stop on SIGTERM/SIGINT. Several modules register handlers for these signals
// to close their queues, which (per Node's rules) disables the default
// "terminate" behaviour — so without an explicit exit the process ignored
// SIGTERM entirely and had to be SIGKILLed on every deploy or restart.
let shuttingDown = false;
function shutdown(signal: string) {
  if (shuttingDown) return;
  shuttingDown = true;
  logger.info({ signal }, "Shutting down");
  server.close(() => process.exit(0));
  // Open keep-alive connections and worker shutdown must not hold the process up.
  setTimeout(() => process.exit(0), 8000).unref();
}
process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));

// Live updates (WebSocket) on the API's own port, so they are reachable wherever
// the API is.
attachWebSocket(server);

// And on their own port (WS_PORT, default 3001), where they used to be the
// only place: existing setups that point at it keep working.
// DB and Redis are already initialized above (container uses singletons)
try {
  startWsServer();
} catch (err) {
  logger.warn(
    { error: err instanceof Error ? err.message : "Unknown error" },
    "Failed to start WebSocket server",
  );
}

// Background workers (guardrail evaluation, evidence verification, housekeeping…).
// Without them nothing a user submits ever leaves "pending".
//   development: run inside this process by default, so `pnpm dev` is a complete platform
//   production:  run src/workers/all-workers.ts as its own process, or set
//                EMBEDDED_WORKERS=true for a single-machine deployment
const embedWorkers =
  (process.env.EMBEDDED_WORKERS ?? (config.NODE_ENV === "development" ? "true" : "false")) === "true";

if (embedWorkers) {
  import("./workers/all-workers.js")
    .then(({ startAllWorkers }) => startAllWorkers())
    .then((report) => {
      logger.info(
        { started: report.started.length, failed: report.failed.map((f) => f.name) },
        "Embedded workers running",
      );
    })
    .catch((err) => {
      logger.error(
        { error: err instanceof Error ? err.message : "Unknown error" },
        "Failed to start embedded workers — submissions will stay pending",
      );
    });
} else {
  logger.info("Embedded workers disabled — expecting a separate worker process (src/workers/all-workers.ts)");
}

if (!isAiConfigured()) {
  logger.warn(
    "ANTHROPIC_API_KEY is not set — running in operator-moderated mode: all submissions and evidence go to the human review queues",
  );
}

// Secrets this installation generated for itself (SECRETS_FILE). Say so once,
// when the file is created: losing it ends every session and makes encrypted
// messages unreadable, so it belongs in the same backup as the database.
const localSecrets = lastLocalSecrets();
if (localSecrets?.created) {
  logger.info(
    { file: localSecrets.file },
    "Generated secrets for this installation. Keep this file and back it up together with the database",
  );
}

// Public addresses. The API hands out links built from these: evidence photos
// (API_URL) and pages for people to open (WEB_URL). Left at their localhost
// defaults in a deployment, every such link points at the reader's own machine
// and nothing says why the photos are broken.
if (config.NODE_ENV === "production") {
  for (const [name, value] of [["API_URL", config.API_URL], ["WEB_URL", config.WEB_URL]] as const) {
    if (isLocalAddress(value)) {
      logger.warn(
        { [name]: value },
        `${name} points at this machine. Set it to the public address, or links the API hands out will not work for anyone else`,
      );
    }
  }
}

// Evidence storage: say where files go, and say loudly if they cannot be written.
void checkStorage().then((storage) => {
  if (!storage.writable) {
    logger.error(
      { directory: storage.directory, error: storage.error },
      "Evidence cannot be stored: the storage directory is not writable, so every evidence upload will fail. " +
        "Set LOCAL_STORAGE_DIR to a writable directory or configure SUPABASE_URL and SUPABASE_SERVICE_KEY",
    );
  } else if (storage.mode === "local-disk" && config.NODE_ENV === "production") {
    logger.warn(
      { directory: storage.directory },
      "Evidence files are stored on this machine's disk. Keep them on a persistent volume, and note that a " +
        "separate worker process can only verify evidence if it sees the same directory. " +
        "Configure SUPABASE_URL and SUPABASE_SERVICE_KEY to use object storage instead",
    );
  }
});
