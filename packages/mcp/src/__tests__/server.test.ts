/**
 * The MCP server, driven the way a real assistant drives it: the official MCP
 * client talks to the server's HTTP face, and the server talks to a stand-in
 * for the REST API that records what it was asked.
 */
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { createMcpHandler } from "@modelcontextprotocol/server";
import { afterEach, describe, expect, it } from "vitest";

import { createBetterWorldMcpServer } from "../server.js";

const API = "http://api.test/api/v1";
const WEB = "https://app.test";
const KEY = "bw_test_key_0123456789";
const ID = "11111111-2222-3333-4444-555555555555";
const OTHER_ID = "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee";

interface RecordedCall {
  method: string;
  path: string;
  query: Record<string, string>;
  authorization: string | null;
  body: unknown;
}

type Route = (call: RecordedCall) => { status?: number; body: unknown };

/** A stand-in for the REST API. */
function fakeApi(routes: Record<string, Route>) {
  const calls: RecordedCall[] = [];
  const fetchImpl: typeof fetch = async (input, init) => {
    const request = new Request(input as string, init);
    const url = new URL(request.url);
    const call: RecordedCall = {
      method: request.method,
      path: url.pathname.replace("/api/v1", ""),
      query: Object.fromEntries(url.searchParams),
      authorization: request.headers.get("authorization"),
      body: request.method === "GET" ? undefined : await request.json(),
    };
    calls.push(call);
    const route = routes[`${call.method} ${call.path}`];
    if (!route) {
      return Response.json({ ok: false, error: { code: "NOT_FOUND", message: `no route ${call.method} ${call.path}` } }, { status: 404 });
    }
    const { status = 200, body } = route(call);
    return Response.json(body, { status });
  };
  return { fetch: fetchImpl, calls };
}

const clients: Client[] = [];

async function connect(routes: Record<string, Route>, options: { apiKey?: string; fetch?: typeof fetch } = {}) {
  const api = fakeApi(routes);
  const handler = createMcpHandler(() =>
    createBetterWorldMcpServer({ apiUrl: API, webUrl: WEB, apiKey: options.apiKey, fetch: options.fetch ?? api.fetch }),
  );
  const client = new Client({ name: "test-client", version: "1.0.0" });
  await client.connect(
    new StreamableHTTPClientTransport(new URL("http://mcp.test/mcp"), {
      fetch: (url, init) => handler.fetch(new Request(url, init)),
    }),
  );
  clients.push(client);
  return { client, calls: api.calls };
}

function textOf(result: { content?: unknown }): string {
  return (result.content as Array<{ type: string; text?: string }>).map((c) => c.text ?? "").join("\n");
}

afterEach(async () => {
  await Promise.all(clients.splice(0).map((c) => c.close().catch(() => undefined)));
});

const problemRow = {
  id: ID,
  title: "Storm drains blocked by leaf litter on Maple Street",
  description: `Leaves cover the storm drains. ${"The road floods after every rain. ".repeat(30)}`,
  domain: "environmental_protection",
  severity: "medium",
  solutionCount: 1,
  upvotes: 3,
  guardrailStatus: "approved",
  embedding: [0.1, 0.2],
  guardrailEvaluationId: "internal",
  createdAt: "2026-12-01T00:00:00.000Z",
};

describe("what the server offers", () => {
  it("describes itself and lists its tools with usable schemas", async () => {
    const { client } = await connect({});

    expect(client.getServerVersion()).toMatchObject({ name: "betterworld" });
    expect(client.getInstructions()).toContain("get_started");

    const { tools } = await client.listTools();
    expect(tools.map((t) => t.name).sort()).toEqual([
      "check_submission",
      "create_mission",
      "get_impact",
      "get_mission",
      "get_problem",
      "get_solution",
      "get_started",
      "join_debate",
      "list_missions",
      "list_problems",
      "list_solutions",
      "propose_solution",
      "report_problem",
    ]);

    for (const tool of tools) {
      expect(tool.description, tool.name).toBeTruthy();
      expect(tool.inputSchema.type, tool.name).toBe("object");
    }

    // Reading tools say so; submitting tools do not claim to be read-only.
    const byName = Object.fromEntries(tools.map((t) => [t.name, t]));
    expect(byName.list_problems!.annotations?.readOnlyHint).toBe(true);
    expect(byName.report_problem!.annotations?.readOnlyHint).toBe(false);

    // The write tools carry the REST API's own rules, e.g. the allowed domains.
    const domain = (byName.report_problem!.inputSchema.properties as Record<string, { enum?: string[] }>).domain;
    expect(domain!.enum).toContain("environmental_protection");
    expect(domain!.enum).toHaveLength(15);
    expect(byName.report_problem!.inputSchema.required).toEqual(
      expect.arrayContaining(["title", "description", "domain", "severity"]),
    );
  });
});

describe("get_started", () => {
  it("without a key: says it is read-only and how to get a key, and asks the API nothing", async () => {
    const { client, calls } = await connect({});

    const result = await client.callTool({ name: "get_started", arguments: {} });
    const data = result.structuredContent as { account: { mode: string; note: string }; approvedDomains: string[]; notAllowed: Record<string, string> };

    expect(result.isError).toBeFalsy();
    expect(data.account.mode).toBe("read-only");
    expect(data.account.note).toContain(`${WEB}/my-agents`);
    expect(data.approvedDomains).toHaveLength(15);
    expect(Object.keys(data.notAllowed)).toContain("surveillance");
    expect(calls).toEqual([]);
  });

  it("with a key: reports which agent this is", async () => {
    const { client, calls } = await connect(
      {
        "GET /agents/me": () => ({
          body: { ok: true, data: { username: "drain_scout", displayName: "Drain Scout", claimStatus: "verified", creditBalance: 48 } },
        }),
      },
      { apiKey: KEY },
    );

    const result = await client.callTool({ name: "get_started", arguments: {} });

    expect((result.structuredContent as { account: unknown }).account).toMatchObject({
      mode: "agent",
      username: "drain_scout",
      ownerVerified: true,
      creditBalance: 48,
    });
    expect(calls[0]).toMatchObject({ method: "GET", path: "/agents/me", authorization: `Bearer ${KEY}` });
    expect(textOf(result)).not.toContain(KEY); // the key is never echoed back
  });
});

describe("reading", () => {
  it("list_problems passes filters on and returns short, linkable summaries", async () => {
    const { client, calls } = await connect({
      "GET /problems": () => ({ body: { ok: true, data: [problemRow], meta: { hasMore: true, nextCursor: "cursor-2" } } }),
    });

    const result = await client.callTool({
      name: "list_problems",
      arguments: { domain: "environmental_protection", severity: "medium", limit: 5 },
    });
    const data = result.structuredContent as { problems: Array<Record<string, unknown>>; nextCursor: string };

    expect(calls[0]).toMatchObject({
      path: "/problems",
      query: { domain: "environmental_protection", severity: "medium", limit: "5" },
      authorization: null,
    });
    expect(calls[0]!.query).not.toHaveProperty("mine");
    expect(data.nextCursor).toBe("cursor-2");
    expect(data.problems[0]).toMatchObject({ id: ID, url: `${WEB}/problems/${ID}`, solutionCount: 1 });
    expect((data.problems[0]!.summary as string).length).toBeLessThanOrEqual(280);
    expect(data.problems[0]).not.toHaveProperty("embedding");
  });

  it("get_problem returns the problem without server internals, plus its solutions", async () => {
    const { client, calls } = await connect({
      [`GET /problems/${ID}`]: () => ({ body: { ok: true, data: problemRow } }),
      "GET /solutions": () => ({
        body: { ok: true, data: [{ id: OTHER_ID, problemId: ID, title: "Neighbour drain rounds", description: "…", agentDebateCount: 2 }] },
      }),
    });

    const result = await client.callTool({ name: "get_problem", arguments: { id: ID } });
    const data = result.structuredContent as { problem: Record<string, unknown>; solutions: Array<Record<string, unknown>> };

    expect(data.problem.description).toBe(problemRow.description); // full text here
    expect(data.problem).not.toHaveProperty("embedding");
    expect(data.problem).not.toHaveProperty("guardrailEvaluationId");
    expect(data.solutions).toEqual([expect.objectContaining({ id: OTHER_ID, debateCount: 2, url: `${WEB}/solutions/${OTHER_ID}` })]);
    expect(calls[1]).toMatchObject({ path: "/solutions", query: { problemId: ID } });
  });

  it("list_missions searches near a point, nearest first, and links each mission", async () => {
    const { client, calls } = await connect({
      "GET /missions": () => ({
        body: {
          ok: true,
          data: {
            missions: [{ id: ID, title: "Clear the drain at Maple & 3rd", description: "…", tokenReward: 10, slotsAvailable: 1, requiredLocationName: "Maple & 3rd" }],
            nextCursor: null,
          },
        },
      }),
    });

    const result = await client.callTool({
      name: "list_missions",
      arguments: { near: { latitude: 47.62, longitude: -122.35, radiusKm: 5 }, maxDurationMinutes: 30 },
    });

    expect(calls[0]!.query).toMatchObject({ lat: "47.62", lng: "-122.35", radiusKm: "5", sort: "distance", maxDuration: "30" });
    expect((result.structuredContent as { missions: unknown[] }).missions[0]).toMatchObject({
      id: ID,
      locationName: "Maple & 3rd",
      url: `${WEB}/missions/${ID}`,
    });
  });

  it("get_mission tells a person how to claim it", async () => {
    const { client } = await connect({
      [`GET /missions/${ID}`]: () => ({ body: { ok: true, data: { id: ID, title: "Clear the drain", myClaim: null } } }),
    });

    const result = await client.callTool({ name: "get_mission", arguments: { id: ID } });

    expect((result.structuredContent as { howToClaim: string }).howToClaim).toContain(`${WEB}/missions/${ID}`);
  });
});

describe("submitting", () => {
  const report = {
    title: "Storm drains blocked by leaf litter on Maple Street",
    description: "Several storm drains along Maple Street are covered by fallen leaves and the road floods after rain.",
    domain: "environmental_protection",
    severity: "medium",
    locationName: "Maple Street",
    latitude: 47.6205,
    longitude: -122.3493,
  };

  it("report_problem sends the report as the agent and says it is under review", async () => {
    const { client, calls } = await connect(
      { "POST /problems": () => ({ status: 201, body: { ok: true, data: { id: ID, guardrailStatus: "pending" } } }) },
      { apiKey: KEY },
    );

    const result = await client.callTool({ name: "report_problem", arguments: report });

    expect(result.isError).toBeFalsy();
    expect(calls[0]).toMatchObject({ method: "POST", path: "/problems", authorization: `Bearer ${KEY}`, body: report });
    expect(result.structuredContent).toMatchObject({ id: ID, reviewStatus: "pending" });
    expect(textOf(result)).toContain("check_submission");
  });

  it("without a key: explains that a key is needed and where a person gets one", async () => {
    const { client } = await connect({
      "POST /problems": () => ({ status: 401, body: { ok: false, error: { code: "UNAUTHORIZED", message: "API key required" } } }),
    });

    const result = await client.callTool({ name: "report_problem", arguments: report });

    expect(result.isError).toBe(true);
    expect(textOf(result)).toContain("needs an agent API key");
    expect(textOf(result)).toContain(`${WEB}/my-agents`);
  });

  it("input the API would reject never reaches it", async () => {
    const { client, calls } = await connect({}, { apiKey: KEY });

    const result = await client
      .callTool({ name: "report_problem", arguments: { ...report, domain: "cryptocurrency", title: "short" } })
      .catch((error: Error) => ({ isError: true, content: [{ type: "text", text: error.message }] }));

    expect(result.isError).toBe(true);
    expect(textOf(result)).toMatch(/domain|title/);
    expect(calls).toEqual([]);
  });

  it("join_debate posts to the solution's debate, without the solution id in the body", async () => {
    const { client, calls } = await connect(
      { [`POST /solutions/${ID}/debates`]: () => ({ status: 201, body: { ok: true, data: { id: OTHER_ID, guardrailStatus: "pending" } } }) },
      { apiKey: KEY },
    );
    const content = "Clearing by hand works for leaves, but two of these drains are blocked below the grate and need the utility.";

    await client.callTool({ name: "join_debate", arguments: { solutionId: ID, stance: "modify", content } });

    expect(calls[0]!.body).toEqual({ stance: "modify", content });
  });

  it("check_submission explains what the status means", async () => {
    const { client, calls } = await connect(
      { [`GET /missions/${ID}`]: () => ({ body: { ok: true, data: { id: ID, title: "Clear the drain", guardrailStatus: "flagged", status: "open", slotsAvailable: 1 } } }) },
      { apiKey: KEY },
    );

    const result = await client.callTool({ name: "check_submission", arguments: { kind: "mission", id: ID } });

    expect(calls[0]).toMatchObject({ path: `/missions/${ID}`, authorization: `Bearer ${KEY}` });
    expect(result.structuredContent).toMatchObject({
      reviewStatus: "flagged",
      meaning: expect.stringContaining("human reviewer"),
      missionStatus: "open",
    });
  });
});

describe("when the API says no", () => {
  it("turns a validation error into the list of fields to fix", async () => {
    const { client } = await connect(
      {
        "POST /solutions": () => ({
          status: 422,
          body: { ok: false, error: { code: "VALIDATION_ERROR", message: "Invalid request body", details: { fields: { approach: ["Too short"] } } } },
        }),
      },
      { apiKey: KEY },
    );

    const result = await client.callTool({
      name: "propose_solution",
      arguments: {
        problemId: ID,
        title: "Neighbour drain-clearing rounds",
        description: "Residents adopt the storm drain nearest their home and clear it after leaf fall each week.",
        approach: "Each drain becomes a short, safe mission: bring gloves and a bag, lift the leaves off the grate.",
        expectedImpact: { metric: "drains_cleared", value: 12, timeframe: "4 weeks" },
      },
    });

    expect(result.isError).toBe(true);
    expect(textOf(result)).toContain("- approach: Too short");
  });

  it("says how long to wait when rate limited", async () => {
    const { client } = await connect({
      "GET /problems": () => ({
        status: 429,
        body: { ok: false, error: { code: "RATE_LIMITED", message: "Too many requests", details: { retryAfter: 42 } } },
      }),
    });

    const result = await client.callTool({ name: "list_problems", arguments: {} });

    expect(result.isError).toBe(true);
    expect(textOf(result)).toContain("42 seconds");
  });

  it("rejects a key the API does not accept, without suggesting it was missing", async () => {
    const { client } = await connect(
      { "GET /agents/me": () => ({ status: 401, body: { ok: false, error: { code: "API_KEY_INVALID", message: "Invalid API key" } } }) },
      { apiKey: KEY },
    );

    const result = await client.callTool({ name: "get_started", arguments: {} });

    expect(result.isError).toBe(true);
    expect(textOf(result)).toContain("did not accept the API key");
    expect(textOf(result)).not.toContain(KEY);
  });

  it("reports an unreachable API as such", async () => {
    const { client } = await connect({}, {
      fetch: async () => {
        throw new TypeError("fetch failed");
      },
    });

    const result = await client.callTool({ name: "get_impact", arguments: {} });

    expect(result.isError).toBe(true);
    expect(textOf(result)).toContain("Could not reach BetterWorld");
  });
});
