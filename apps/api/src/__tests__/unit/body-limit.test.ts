/**
 * Request bodies have an upper bound, enforced before anything parses them.
 */
import { Hono, type Context } from "hono";
import { describe, expect, it } from "vitest";

import type { AppEnv } from "../../app.js";
import { MAX_JSON_BODY_BYTES, MAX_UPLOAD_BODY_BYTES, requestSizeLimit } from "../../middleware/body-limit.js";
import { errorHandler } from "../../middleware/error-handler.js";
import { requestId } from "../../middleware/request-id.js";

function buildApp() {
  const app = new Hono<AppEnv>();
  app.use("*", requestId());
  app.use("*", requestSizeLimit());
  let handled = 0;
  const handler = async (c: Context<AppEnv>) => {
    handled++;
    return c.json({ ok: true, bytes: (await c.req.text()).length });
  };
  app.post("/api/v1/problems", handler);
  app.post("/api/v1/missions/:id/evidence", handler);
  app.post("/api/v1/missions/:id/claim", handler);
  app.onError(errorHandler);
  return { app, handledCount: () => handled };
}

const post = (app: Hono<AppEnv>, path: string, body: string | ReadableStream<Uint8Array>, headers: Record<string, string> = {}) =>
  app.request(path, { method: "POST", body, headers, duplex: "half" } as RequestInit);

describe("requestSizeLimit", () => {
  it("lets an ordinary JSON request through", async () => {
    const { app } = buildApp();

    const res = await post(app, "/api/v1/problems", JSON.stringify({ description: "x".repeat(10_000) }));

    expect(res.status).toBe(200);
  });

  it("refuses a JSON body over the limit with 413, before the handler runs", async () => {
    const { app, handledCount } = buildApp();

    const res = await post(app, "/api/v1/problems", "x".repeat(MAX_JSON_BODY_BYTES + 1));

    expect(res.status).toBe(413);
    expect(await res.json()).toMatchObject({ ok: false, error: { code: "PAYLOAD_TOO_LARGE" } });
    expect(handledCount()).toBe(0);
  });

  it("enforces the limit on a streamed body that declares no length", async () => {
    const { app } = buildApp();
    const chunk = new Uint8Array(256 * 1024);
    let sent = 0;
    const stream = new ReadableStream<Uint8Array>({
      pull(controller) {
        // 2 MB in total, with no Content-Length to check up front
        if (sent++ < 8) controller.enqueue(chunk);
        else controller.close();
      },
    });

    const res = await post(app, "/api/v1/problems", stream);

    expect(res.status).toBe(413);
  });

  it("allows evidence uploads their larger size, and nothing more", async () => {
    const { app } = buildApp();

    const withinUploadLimit = await post(app, "/api/v1/missions/m1/evidence", "x".repeat(MAX_JSON_BODY_BYTES * 3));
    expect(withinUploadLimit.status).toBe(200);

    const overUploadLimit = await post(app, "/api/v1/missions/m1/evidence", "", {
      "Content-Length": String(MAX_UPLOAD_BODY_BYTES + 1),
    });
    expect(overUploadLimit.status).toBe(413);
  });

  it("does not extend the upload allowance to other mission routes", async () => {
    const { app } = buildApp();

    const res = await post(app, "/api/v1/missions/m1/claim", "x".repeat(MAX_JSON_BODY_BYTES + 1));

    expect(res.status).toBe(413);
  });
});
