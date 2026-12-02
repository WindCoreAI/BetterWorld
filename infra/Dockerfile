# API image. Two stages: the first installs dependencies, the second is what runs.
#
# The server runs TypeScript directly through tsx, so there is no compile step —
# pnpm's workspace symlinks under node_modules are copied over as they are.

# ── Stage 1: install production dependencies ─────────────────────────────────
FROM node:22-slim AS deps
RUN corepack enable pnpm

WORKDIR /app

# Manifests first, so this layer is rebuilt only when dependencies change.
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json turbo.json ./
# Changes this project makes to its dependencies; the install applies them and
# refuses to run without them.
COPY patches patches/
COPY apps/api/package.json apps/api/
COPY packages/shared/package.json packages/shared/
COPY packages/db/package.json packages/db/
COPY packages/guardrails/package.json packages/guardrails/
COPY packages/mcp/package.json packages/mcp/

# Production dependencies only: test runners, linters and build tools have no
# business in the running image, and each one is more surface for the scanner
# (and an attacker) to find something in.
RUN pnpm install --frozen-lockfile --prod

# ── Stage 2: runtime ─────────────────────────────────────────────────────────
FROM node:22-slim

# - Apply the distribution's security updates; the base tag can lag behind them.
# - Remove npm, corepack and yarn. Nothing here installs packages at runtime,
#   and the package managers bundle their own dependency trees, which is where
#   most of this image's scanner findings came from.
RUN apt-get update \
    && apt-get upgrade -y \
    && rm -rf /var/lib/apt/lists/* \
    && rm -rf /usr/local/lib/node_modules/npm /usr/local/lib/node_modules/corepack \
              /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack \
              /usr/local/bin/yarn /usr/local/bin/yarnpkg /opt/yarn-*

# T029: Non-root user for defense-in-depth (Sprint 20 Security Hardening)
RUN addgroup --system --gid 1001 nodejs && \
    adduser --system --uid 1001 betterworld

WORKDIR /app

COPY --from=deps /app ./

# Source and config files
COPY apps/api/src apps/api/src
COPY apps/api/public apps/api/public
COPY apps/api/tsconfig.json apps/api/
COPY packages/shared/src packages/shared/src
COPY packages/db/src packages/db/src
# Migrations, so this image can bring its own database up to date:
#   ./apps/api/node_modules/.bin/tsx packages/db/src/migrate.ts
COPY packages/db/drizzle packages/db/drizzle
COPY packages/guardrails/src packages/guardrails/src
COPY packages/mcp/src packages/mcp/src
COPY tsconfig.json ./

ENV NODE_ENV=production
EXPOSE 4000

# Evidence files live here when no object storage (Supabase) is configured.
# /app is read-only to the server's user, so without this every evidence
# upload failed with "permission denied". Mount a volume at /data to keep the
# files across deploys; the worker needs the same volume to read them.
ENV LOCAL_STORAGE_DIR=/data/storage
RUN mkdir -p /data/storage && chown -R betterworld:nodejs /data
VOLUME ["/data"]

# T029: Run as non-root user
USER betterworld

# T029: Health check for container orchestration
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD ["node", "-e", "fetch('http://localhost:4000/api/v1/health').then(r => r.ok ? process.exit(0) : process.exit(1)).catch(() => process.exit(1))"]

CMD ["./apps/api/node_modules/.bin/tsx", "apps/api/src/index.ts"]
