import { Hono } from "hono";

import { optionalAuth } from "./middleware/auth.js";
import { requestSizeLimit } from "./middleware/body-limit.js";
import { corsMiddleware } from "./middleware/cors.js";
import { errorHandler } from "./middleware/error-handler.js";
import { loggerMiddleware } from "./middleware/logger.js";
import { rateLimit } from "./middleware/rate-limit.js";
import { requestId } from "./middleware/request-id.js";
import { securityHeaders } from "./middleware/security-headers.js";
import { healthRoutes } from "./routes/health.routes.js";
import { mountMcp } from "./routes/mcp.routes.js";
import metricsRoutes from "./routes/metrics.js";
import { skillsRoutes } from "./routes/skills.routes.js";
import { v1Routes } from "./routes/v1.routes.js";

export type AppEnv = {
  Variables: {
    requestId: string;
    human: {
      id: string;
      email: string;
      displayName: string;
      role: string;
    };
  };
};

export function createApp() {
  const app = new Hono<AppEnv>();

  // Global middleware (order matters)
  app.use("*", requestId());
  app.use("*", securityHeaders());
  app.use("*", corsMiddleware());
  app.use("*", requestSizeLimit());
  app.use("*", loggerMiddleware());
  app.use("*", optionalAuth());
  app.use("*", rateLimit());

  // Routes
  app.route("/", healthRoutes);
  app.route("/", skillsRoutes);
  app.route("/metrics", metricsRoutes);
  app.route("/api/v1", v1Routes);

  // Model Context Protocol endpoint. Mounted last: its tools call the routes above.
  mountMcp(app);

  // 404 fallback
  app.notFound((c) => {
    return c.json(
      {
        ok: false,
        error: {
          code: "NOT_FOUND" as const,
          message: `Route ${c.req.method} ${c.req.path} not found`,
        },
        requestId: c.get("requestId"),
      },
      404,
    );
  });

  // Global error handler
  app.onError(errorHandler);

  return app;
}
