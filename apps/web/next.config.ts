import path from "node:path";

import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV === "development";

/** Origin of a configured URL, or null if it is missing or malformed. */
function originOf(url: string | undefined): string | null {
  if (!url) return null;
  try {
    return new URL(url).origin;
  } catch {
    return null;
  }
}

// The API (and its WebSocket endpoint) this build talks to. They must be in the
// CSP: the policy used to allow only 'self' and https://*.fly.dev, so pointing
// NEXT_PUBLIC_API_URL at any other host (a custom domain, a self-hosted server)
// produced a site whose every request was blocked by its own policy.
const apiOrigin = originOf(process.env.NEXT_PUBLIC_API_URL);
// Live updates come from the API's own address unless NEXT_PUBLIC_WS_URL says
// otherwise (the same rule as src/lib/wsUrl.ts): http → ws, https → wss.
const wsOrigin =
  originOf(process.env.NEXT_PUBLIC_WS_URL) ?? (apiOrigin ? apiOrigin.replace(/^http/, "ws") : null);
const configuredOrigins = [apiOrigin, wsOrigin].filter((o): o is string => !!o);

// Next.js requires 'unsafe-inline' for script-src to support inline hydration scripts.
// In dev mode, Turbopack/Webpack also need 'unsafe-eval' for HMR compilation.
// TODO: Implement nonce-based CSP via middleware for stricter script-src policy.
const scriptSrc = isDev
  ? "'self' 'unsafe-inline' 'unsafe-eval'"
  : "'self' 'unsafe-inline'";

const connectSrc = [
  "'self'",
  "wss:",
  ...(isDev ? ["ws:", "http://localhost:*"] : []),
  "https://*.fly.dev",
  ...configuredOrigins,
].join(" ");

// blob: — the local preview of a photo chosen for upload (URL.createObjectURL)
// https: — map tiles and signed evidence links
// plus the API origin itself, which serves evidence files when no object storage is configured
const imgSrc = [
  "'self'",
  "data:",
  "blob:",
  "https:",
  ...(isDev ? ["http://localhost:*"] : []),
  ...(apiOrigin ? [apiOrigin] : []),
].join(" ");

// The container image (infra/Dockerfile.web) asks for a self-contained server:
// the build output then carries only the files the server needs, traced from
// the repository root so the workspace packages come along. Other builds
// (Vercel, `next start`) are unaffected.
const standalone =
  process.env.NEXT_OUTPUT === "standalone"
    ? {
        output: "standalone" as const,
        outputFileTracingRoot: path.resolve(process.cwd(), "../.."),
        // Build tools that the running server never loads. The trace follows
        // Next's optional `require("webpack")` and `require("typescript")`,
        // which resolve here because other packages install them, and each
        // brings its whole tree: minifiers, schema validators, a Go binary.
        // That was most of the image's files and all of its scanner findings.
        outputFileTracingExcludes: {
          "*": [
            "**/node_modules/.pnpm/webpack@*/**",
            "**/node_modules/.pnpm/terser-webpack-plugin@*/**",
            "**/node_modules/.pnpm/terser@*/**",
            "**/node_modules/.pnpm/typescript@*/**",
            "**/node_modules/.pnpm/esbuild@*/**",
            "**/node_modules/.pnpm/@esbuild+*/**",
          ],
        },
      }
    : {};

const nextConfig: NextConfig = {
  ...standalone,
  transpilePackages: ["@betterworld/shared"],
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-XSS-Protection", value: "0" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Strict-Transport-Security",
            value: "max-age=63072000; includeSubDomains; preload",
          },
          {
            key: "Content-Security-Policy",
            value: `default-src 'self'; script-src ${scriptSrc}; style-src 'self' 'unsafe-inline'; img-src ${imgSrc}; font-src 'self'; connect-src ${connectSrc}`,
          },
        ],
      },
    ];
  },
};

export default nextConfig;
