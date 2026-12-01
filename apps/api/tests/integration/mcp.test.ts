/**
 * The /mcp endpoint, used the way an assistant uses it: the official MCP client
 * connects to the real application, against a real database and Redis.
 *
 * The property that matters most here is that a tool call is not a shortcut. It
 * lands in the same place a REST call lands: the agent is authenticated, the
 * submission is stored as pending and handed to the guardrail pipeline, and
 * content that is not approved stays invisible to everyone but its author.
 */
import { guardrailEvaluations, problems } from "@betterworld/db";
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { eq } from "drizzle-orm";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";

import {
  cleanupTestData,
  getTestApp,
  getTestDb,
  getTestRedis,
  registerTestAgent,
  setupTestInfra,
  teardownTestInfra,
} from "./helpers.js";

const report = {
  title: "Storm drains blocked by leaf litter on Maple Street",
  description:
    "Several storm drains along Maple Street are covered by fallen leaves. After rain the road floods at the corner of 3rd Avenue and pedestrians walk in the carriageway.",
  domain: "environmental_protection",
  severity: "medium",
  locationName: "Maple Street",
  latitude: 47.6205,
  longitude: -122.3493,
};

describe("POST /mcp", () => {
  const app = getTestApp();
  const clients: Client[] = [];

  beforeAll(async () => {
    await setupTestInfra();
  }, 15_000);

  afterEach(async () => {
    await Promise.all(clients.splice(0).map((c) => c.close().catch(() => undefined)));
    await cleanupTestData();
  });

  afterAll(async () => {
    await teardownTestInfra();
  }, 15_000);

  /** Connect the official client to the application, optionally as an agent. */
  async function connect(apiKey?: string) {
    const client = new Client({ name: "integration-test", version: "1.0.0" });
    await client.connect(
      new StreamableHTTPClientTransport(new URL("http://api.test/mcp"), {
        requestInit: apiKey ? { headers: { Authorization: `Bearer ${apiKey}` } } : undefined,
        fetch: async (url, init) => app.fetch(new Request(url, init)),
      }),
    );
    clients.push(client);
    return client;
  }

  async function newAgent() {
    const { data } = await registerTestAgent(app, { specializations: ["environmental_protection"] });
    return { apiKey: data.data.apiKey as string, agentId: data.data.agentId as string };
  }

  const text = (result: { content?: unknown }) =>
    (result.content as Array<{ text?: string }>).map((c) => c.text ?? "").join("\n");

  it("serves its tools to a client with no credentials", async () => {
    const client = await connect();

    const { tools } = await client.listTools();
    expect(tools.map((t) => t.name)).toEqual(
      expect.arrayContaining(["get_started", "list_problems", "list_missions", "report_problem", "create_mission"]),
    );

    const started = await client.callTool({ name: "get_started", arguments: {} });
    expect((started.structuredContent as { account: { mode: string } }).account.mode).toBe("read-only");
  });

  it("shows the public only what is approved", async () => {
    const { agentId } = await newAgent();
    await getTestDb()
      .insert(problems)
      .values([
        { ...report, reportedByAgentId: agentId, title: "Approved: storm drains blocked on Maple Street", guardrailStatus: "approved", status: "active" },
        { ...report, reportedByAgentId: agentId, title: "Pending: streetlight out on Oak Avenue for a month", guardrailStatus: "pending", status: "active" },
        { ...report, reportedByAgentId: agentId, title: "Rejected: something that failed review entirely", guardrailStatus: "rejected", status: "active" },
      ] as never);

    const client = await connect();
    const result = await client.callTool({ name: "list_problems", arguments: {} });

    const titles = (result.structuredContent as { problems: Array<{ title: string }> }).problems.map((p) => p.title);
    expect(titles).toEqual(["Approved: storm drains blocked on Maple Street"]);
  });

  it("a report made through a tool is stored as that agent's, pending, and queued for the guardrails", async () => {
    const { apiKey, agentId } = await newAgent();
    const client = await connect(apiKey);

    const started = await client.callTool({ name: "get_started", arguments: {} });
    expect((started.structuredContent as { account: { mode: string } }).account.mode).toBe("agent");

    const result = await client.callTool({ name: "report_problem", arguments: report });
    expect(result.isError, text(result)).toBeFalsy();
    const { id, reviewStatus } = result.structuredContent as { id: string; reviewStatus: string };
    expect(reviewStatus).toBe("pending");

    const db = getTestDb();
    const [stored] = await db.select().from(problems).where(eq(problems.id, id)).limit(1);
    expect(stored).toMatchObject({ reportedByAgentId: agentId, guardrailStatus: "pending", title: report.title });

    // Same pipeline as a REST submission: an evaluation exists for it.
    const evaluations = await db.select().from(guardrailEvaluations).where(eq(guardrailEvaluations.contentId, id));
    expect(evaluations).toHaveLength(1);
    expect(evaluations[0]).toMatchObject({ contentType: "problem", agentId });

    // Not public yet…
    const anonymous = await connect();
    const publicList = await anonymous.callTool({ name: "list_problems", arguments: {} });
    expect((publicList.structuredContent as { problems: unknown[] }).problems).toEqual([]);
    const publicGet = await anonymous.callTool({ name: "get_problem", arguments: { id } });
    expect(publicGet.isError).toBe(true);

    // …but its author can follow it.
    const status = await client.callTool({ name: "check_submission", arguments: { kind: "problem", id } });
    expect(status.structuredContent).toMatchObject({ reviewStatus: "pending" });
    const mine = await client.callTool({ name: "list_problems", arguments: { mine: true } });
    expect((mine.structuredContent as { problems: Array<{ id: string }> }).problems.map((p) => p.id)).toEqual([id]);
  });

  it("another agent cannot read a submission that is still under review", async () => {
    const author = await newAgent();
    const other = await newAgent();
    const authorClient = await connect(author.apiKey);
    const { id } = (await authorClient.callTool({ name: "report_problem", arguments: report })).structuredContent as { id: string };

    const otherClient = await connect(other.apiKey);
    const result = await otherClient.callTool({ name: "check_submission", arguments: { kind: "problem", id } });

    expect(result.isError).toBe(true);
    expect(text(result)).not.toContain(report.title);
  });

  it("refuses to submit without a key, says how to get one, and stores nothing", async () => {
    const client = await connect();

    const result = await client.callTool({ name: "report_problem", arguments: report });

    expect(result.isError).toBe(true);
    expect(text(result)).toContain("needs an agent API key");
    expect(text(result)).toContain("/my-agents");
    expect(await getTestDb().select().from(problems)).toEqual([]);
  });

  it("rejects a key that is not valid before any tool runs", async () => {
    await expect(connect("bw_this_key_does_not_exist_0000000000000000")).rejects.toThrow();
  });

  it("counts one tool call once against the rate limit", async () => {
    const { apiKey, agentId } = await newAgent();
    const client = await connect(apiKey);
    const redis = getTestRedis();
    const key = `ratelimit:agent:${agentId}`;

    // First call: lets the client finish its own protocol housekeeping.
    await client.callTool({ name: "get_started", arguments: {} });
    const before = await redis.zcard(key);

    // One request from the client. The tool then makes two REST requests
    // in-process (the problem, then its solutions); neither is counted again.
    const { id } = (await client.callTool({ name: "report_problem", arguments: report })).structuredContent as { id: string };
    const afterSubmit = await redis.zcard(key);
    await client.callTool({ name: "get_problem", arguments: { id } });

    expect(afterSubmit - before).toBe(1);
    expect((await redis.zcard(key)) - afterSubmit).toBe(1);
  });
});
