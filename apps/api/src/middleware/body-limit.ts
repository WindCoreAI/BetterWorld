/**
 * Upper bound on request body size.
 *
 * There was none: the server read whatever it was sent into memory before any
 * handler or validator looked at it, so one request with a very large body
 * could exhaust the process. Everything the API accepts as JSON is small (the
 * longest field is 20,000 characters); only evidence uploads are large.
 */
import { AppError } from "@betterworld/shared";
import type { MiddlewareHandler } from "hono";
import { bodyLimit } from "hono/body-limit";

import { MAX_FILE_SIZE, MAX_FILES_PER_SUBMISSION } from "../lib/evidence-helpers.js";

const MB = 1024 * 1024;

/** JSON requests. */
export const MAX_JSON_BODY_BYTES = 1 * MB;

/** Evidence uploads: the files the route accepts, plus room for form fields and multipart framing. */
export const MAX_UPLOAD_BODY_BYTES = MAX_FILE_SIZE * MAX_FILES_PER_SUBMISSION + 2 * MB;

const EVIDENCE_UPLOAD = /^\/api\/v1\/missions\/[^/]+\/evidence\/?$/;

function tooLarge(limitBytes: number): never {
  throw new AppError("PAYLOAD_TOO_LARGE", `Request body is too large (limit ${Math.round(limitBytes / MB)} MB)`, {
    limitBytes,
  });
}

export function requestSizeLimit(): MiddlewareHandler {
  const json = bodyLimit({ maxSize: MAX_JSON_BODY_BYTES, onError: () => tooLarge(MAX_JSON_BODY_BYTES) });
  const upload = bodyLimit({ maxSize: MAX_UPLOAD_BODY_BYTES, onError: () => tooLarge(MAX_UPLOAD_BODY_BYTES) });

  return (c, next) => (c.req.method === "POST" && EVIDENCE_UPLOAD.test(c.req.path) ? upload : json)(c, next);
}
