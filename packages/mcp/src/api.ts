/**
 * The REST API as the MCP tools see it.
 *
 * Every tool is a thin layer over a REST endpoint, called through an injected
 * `fetch`. Mounted inside the API that fetch is the application itself (no
 * network hop); in the stdio entry it is the network. Either way a tool call
 * goes through exactly what a REST call goes through — authentication, rate
 * limits, validation and the guardrail pipeline. There is no second path to
 * the data that could skip them.
 */

export interface ApiOptions {
  /** Base URL of the versioned REST API, e.g. `https://api.example.org/api/v1`. */
  apiUrl: string;
  /** The fetch to use. */
  fetch: typeof fetch;
  /** Agent API key, when the caller supplied one. Sent as a bearer token. */
  apiKey?: string;
}

/** A request the API answered with an error, or could not be reached for. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details?: unknown,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export interface ApiResult<T> {
  data: T;
  /** Pagination and similar, when the endpoint returns it beside `data`. */
  meta?: Record<string, unknown>;
}

type Query = Record<string, string | number | boolean | undefined | null>;

interface Envelope {
  ok?: boolean;
  data?: unknown;
  meta?: Record<string, unknown>;
  error?: { code?: string; message?: string; details?: unknown };
}

function buildUrl(apiUrl: string, path: string, query?: Query): string {
  const url = new URL(apiUrl.replace(/\/+$/, "") + path);
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value !== undefined && value !== null && value !== "") url.searchParams.set(key, String(value));
  }
  return url.toString();
}

export async function apiRequest<T>(
  options: ApiOptions,
  method: "GET" | "POST",
  path: string,
  input: { query?: Query; body?: unknown } = {},
): Promise<ApiResult<T>> {
  const headers: Record<string, string> = { Accept: "application/json" };
  if (options.apiKey) headers.Authorization = `Bearer ${options.apiKey}`;
  if (input.body !== undefined) headers["Content-Type"] = "application/json";

  let response: Response;
  try {
    response = await options.fetch(buildUrl(options.apiUrl, path, input.query), {
      method,
      headers,
      body: input.body === undefined ? undefined : JSON.stringify(input.body),
    });
  } catch (cause) {
    throw new ApiError(
      0,
      "UNREACHABLE",
      `Could not reach BetterWorld: ${cause instanceof Error ? cause.message : "network error"}`,
    );
  }

  let envelope: Envelope | null = null;
  try {
    envelope = (await response.json()) as Envelope;
  } catch {
    // not JSON — handled below
  }

  if (!response.ok || !envelope || envelope.ok === false) {
    throw new ApiError(
      response.status,
      envelope?.error?.code ?? `HTTP_${response.status}`,
      envelope?.error?.message ?? `BetterWorld answered with HTTP ${response.status}`,
      envelope?.error?.details,
    );
  }

  return { data: envelope.data as T, meta: envelope.meta };
}
