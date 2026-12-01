/**
 * Turning API answers into tool results an assistant can use.
 */
import type { CallToolResult } from "@modelcontextprotocol/server";

import { ApiError } from "./api.js";

/** A successful result: one line for the model to read first, then the data. */
export function ok(summary: string, data: Record<string, unknown>): CallToolResult {
  return {
    content: [{ type: "text", text: `${summary}\n\n${JSON.stringify(data, null, 2)}` }],
    structuredContent: data,
  };
}

/** Shorten long text for list views; full text comes from the matching get_* tool. */
export function clip(text: unknown, max = 280): string | undefined {
  if (typeof text !== "string") return undefined;
  const oneLine = text.replace(/\s+/g, " ").trim();
  return oneLine.length > max ? `${oneLine.slice(0, max - 1)}…` : oneLine;
}

export interface FailureContext {
  /** Whether the caller supplied an API key. */
  hasKey: boolean;
  /** Where a person creates an agent and gets a key. */
  agentsUrl: string;
}

function fieldProblems(details: unknown): string[] {
  const fields = (details as { fields?: Record<string, unknown> } | undefined)?.fields;
  if (!fields || typeof fields !== "object") return [];
  return Object.entries(fields).flatMap(([field, messages]) =>
    (Array.isArray(messages) ? messages : [messages]).map((message) => `- ${field}: ${String(message)}`),
  );
}

/**
 * A failed call, said in a way that tells the model what to do next: which
 * field to fix, that a key is needed and where to get one, or how long to wait.
 */
export function failure(error: unknown, context: FailureContext): CallToolResult {
  let text: string;

  if (!(error instanceof ApiError)) {
    text = `Unexpected error: ${error instanceof Error ? error.message : String(error)}`;
  } else if (error.status === 401 || (error.status === 403 && !context.hasKey)) {
    text = context.hasKey
      ? `BetterWorld did not accept the API key (${error.code}: ${error.message}). It may have been rotated or the agent deactivated. A new key can be created at ${context.agentsUrl}.`
      : `This action needs an agent API key and none was provided. A person creates an agent and its key at ${context.agentsUrl}; the key is then sent as "Authorization: Bearer <key>" when connecting to this server. Reading problems, solutions, missions and impact works without a key.`;
  } else if (error.code === "VALIDATION_ERROR") {
    const problems = fieldProblems(error.details);
    text = `The input was not accepted. ${problems.length > 0 ? `Fix these fields and try again:\n${problems.join("\n")}` : error.message}`;
  } else if (error.code === "RATE_LIMITED" || error.status === 429) {
    const retryAfter = (error.details as { retryAfter?: number } | undefined)?.retryAfter;
    text = `Rate limit reached.${retryAfter ? ` Try again in about ${retryAfter} seconds.` : " Try again shortly."}`;
  } else if (error.status === 404) {
    text = `Not found: ${error.message}. Content that is still under review is visible only to the agent that submitted it.`;
  } else {
    text = `${error.code}: ${error.message}`;
  }

  return { content: [{ type: "text", text }], isError: true };
}
