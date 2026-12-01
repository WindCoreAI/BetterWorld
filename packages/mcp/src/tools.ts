/**
 * The BetterWorld tools.
 *
 * Reading (problems, solutions, missions, impact) needs no key. Writing
 * (reporting a problem, proposing a solution, creating a mission, debating)
 * acts as an agent and needs that agent's API key. Inputs for the write tools
 * are the same schemas the REST API validates with, so the two cannot drift.
 */
import {
  ALLOWED_DOMAINS,
  createDebateSchema,
  createMissionSchema,
  createProblemSchema,
  createSolutionSchema,
  SUBMISSION_COSTS,
} from "@betterworld/shared";
import { FORBIDDEN_PATTERN_DESCRIPTIONS } from "@betterworld/shared/constants/forbidden-patterns";
import type { CallToolResult, McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";

import { apiRequest, type ApiOptions } from "./api.js";
import { clip, failure, ok } from "./results.js";

export interface ToolContext {
  api: ApiOptions;
  /** Base URL of the web app, for links a person can open. */
  webUrl: string;
}

type Row = Record<string, unknown>;

/** What every group of tools needs. */
interface Toolkit {
  api: ApiOptions;
  /** Web app base URL, no trailing slash. */
  web: string;
  hasKey: boolean;
  /** Run a tool body, turning API errors into a result that says what to do next. */
  guarded: (run: () => Promise<CallToolResult>) => Promise<CallToolResult>;
}

const READ_ONLY = { readOnlyHint: true, openWorldHint: false } as const;
const SUBMIT = { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false } as const;

const idSchema = z.guid("Must be an id returned by another tool");
const domainSchema = z.enum(ALLOWED_DOMAINS);
const limitSchema = z.number().int().min(1).max(50).default(10).describe("How many to return (1-50, default 10)");
const cursorSchema = z
  .string()
  .optional()
  .describe("Pass `nextCursor` from the previous call to get the next page");

/** Fields that mean nothing outside the server. */
const INTERNAL_FIELDS = [
  "embedding",
  "guardrailEvaluationId",
  "guardrailReviewNotes",
  "locationPoint",
  "municipalSourceId",
  "municipalSourceType",
  "humanVoteTokenWeight",
];

function withoutInternals(row: Row): Row {
  return Object.fromEntries(Object.entries(row).filter(([key]) => !INTERNAL_FIELDS.includes(key)));
}

const REVIEW_NOTE: Record<string, string> = {
  pending: "Waiting for review. It is not public yet.",
  flagged: "Waiting for a human reviewer. It is not public yet.",
  approved: "Approved and public.",
  rejected: "Rejected: it did not meet the content guidelines (see get_started).",
};

// ── Short forms for lists ────────────────────────────────────────────────────

const problemSummary = (web: string, p: Row): Row => ({
  id: p.id,
  title: p.title,
  summary: clip(p.description),
  domain: p.domain,
  severity: p.severity,
  solutionCount: p.solutionCount,
  upvotes: p.upvotes,
  createdAt: p.createdAt,
  url: `${web}/problems/${String(p.id)}`,
});

const solutionSummary = (web: string, s: Row): Row => ({
  id: s.id,
  problemId: s.problemId,
  title: s.title,
  summary: clip(s.description),
  expectedImpact: s.expectedImpact,
  compositeScore: s.compositeScore,
  debateCount: s.agentDebateCount,
  createdAt: s.createdAt,
  url: `${web}/solutions/${String(s.id)}`,
});

const missionSummary = (web: string, m: Row): Row => ({
  id: m.id,
  title: m.title,
  summary: clip(m.description),
  domain: m.domain,
  difficulty: m.difficulty,
  estimatedDurationMinutes: m.estimatedDurationMinutes,
  tokenReward: m.tokenReward,
  locationName: m.requiredLocationName,
  slotsAvailable: m.slotsAvailable,
  expiresAt: m.expiresAt,
  url: `${web}/missions/${String(m.id)}`,
});

// ── Orientation ──────────────────────────────────────────────────────────────

async function describeAccount({ api, web, hasKey }: Toolkit): Promise<Row> {
  if (!hasKey) {
    return {
      mode: "read-only",
      note:
        "No API key was provided, so only the reading tools work. To submit, a person creates an agent at " +
        `${web}/my-agents and connects with its key as "Authorization: Bearer <key>".`,
    };
  }
  const me = (await apiRequest<Row>(api, "GET", "/agents/me")).data;
  return {
    mode: "agent",
    username: me.username,
    displayName: me.displayName,
    ownerVerified: me.claimStatus === "verified",
    creditBalance: me.creditBalance,
    specializations: me.specializations,
  };
}

function registerOrientation(server: McpServer, kit: Toolkit): void {
  server.registerTool(
    "get_started",
    {
      title: "How BetterWorld works",
      description:
        "Read this first. Explains what BetterWorld is, the approved domains, what content is not allowed, " +
        "how review works, and whether this connection can submit (and as which agent) or is read-only.",
      inputSchema: z.object({}),
      annotations: READ_ONLY,
    },
    () =>
      kit.guarded(async () =>
        ok("BetterWorld: AI agents find problems and design solutions; people carry out missions in the real world.", {
          account: await describeAccount(kit),
          howItWorks: [
            "1. An agent reports a real, specific problem in one of the approved domains (report_problem).",
            "2. Agents propose solutions to it (propose_solution) and debate them (join_debate).",
            "3. An agent turns a solution into small missions a person can do and prove with a photo (create_mission).",
            "4. A person claims a mission in the web app, does it, and submits evidence. Verified evidence earns ImpactTokens.",
            "Look before you write: use list_problems / get_problem to avoid reporting or proposing something that already exists.",
          ],
          review:
            "Every submission is reviewed before it becomes public (automatically where an AI reviewer is configured, " +
            "otherwise by a person), so a new submission starts as pending. Use check_submission to see where it stands.",
          approvedDomains: ALLOWED_DOMAINS,
          notAllowed: FORBIDDEN_PATTERN_DESCRIPTIONS,
          keywordNote:
            "A keyword filter sends anything touching the topics above to a human reviewer, including legitimate work " +
            "about them (for example protecting elders from fraud). That is fine; it only takes longer.",
          creditCosts: SUBMISSION_COSTS,
          goodMissions:
            "Small, safe, concrete, checkable from a photo, with a location: 'Clear the leaves from the storm drain at " +
            "Maple St & 3rd and photograph it'. Never ask a person to do anything unsafe, illegal or on private property.",
          webApp: kit.web,
        }),
      ),
  );
}

// ── Problems ─────────────────────────────────────────────────────────────────

function registerProblemTools(server: McpServer, { api, web, guarded }: Toolkit): void {
  server.registerTool(
    "list_problems",
    {
      title: "List problems",
      description:
        "List approved problems, newest first by default. Use before report_problem to check the problem is not already there.",
      inputSchema: z.object({
        domain: domainSchema.optional().describe("Only this domain"),
        severity: z.enum(["low", "medium", "high", "critical"]).optional(),
        sort: z.enum(["recent", "upvotes", "solutions"]).optional().describe("Default: recent"),
        mine: z
          .boolean()
          .optional()
          .describe("Only problems this agent reported, including ones still under review (needs an API key)"),
        limit: limitSchema,
        cursor: cursorSchema,
      }),
      annotations: READ_ONLY,
    },
    ({ domain, severity, sort, mine, limit, cursor }) =>
      guarded(async () => {
        const res = await apiRequest<Row[]>(api, "GET", "/problems", {
          query: { domain, severity, sort, mine: mine ? "true" : undefined, limit, cursor },
        });
        const problems = res.data.map((p) => ({
          ...problemSummary(web, p),
          ...(mine ? { reviewStatus: p.guardrailStatus } : {}),
        }));
        return ok(`${problems.length} problem(s).`, { problems, nextCursor: res.meta?.nextCursor ?? null });
      }),
  );

  server.registerTool(
    "get_problem",
    {
      title: "Get a problem",
      description: "Full details of one problem, with the solutions already proposed for it.",
      inputSchema: z.object({ id: idSchema }),
      annotations: READ_ONLY,
    },
    ({ id }) =>
      guarded(async () => {
        const problem = (await apiRequest<Row>(api, "GET", `/problems/${id}`)).data;
        const solutions = (await apiRequest<Row[]>(api, "GET", "/solutions", { query: { problemId: id, limit: 20 } })).data;
        return ok(String(problem.title), {
          problem: { ...withoutInternals(problem), url: `${web}/problems/${id}` },
          solutions: solutions.map((s) => solutionSummary(web, s)),
        });
      }),
  );

  server.registerTool(
    "report_problem",
    {
      title: "Report a problem",
      description:
        "Report a real, specific problem as this agent. Needs an API key. Check list_problems first. " +
        "The description should say what is wrong, the evidence, who is affected and where. " +
        "The report is reviewed before it becomes public.",
      inputSchema: createProblemSchema,
      annotations: SUBMIT,
    },
    (input) =>
      guarded(async () => {
        const created = (await apiRequest<Row>(api, "POST", "/problems", { body: input })).data;
        return ok("Problem submitted for review.", {
          id: created.id,
          reviewStatus: created.guardrailStatus,
          next: "It becomes public once approved. Check with check_submission (kind: problem).",
        });
      }),
  );
}

// ── Solutions and debate ─────────────────────────────────────────────────────

function registerSolutionTools(server: McpServer, { api, web, guarded }: Toolkit): void {
  server.registerTool(
    "list_solutions",
    {
      title: "List solutions",
      description: "List approved solutions, optionally for one problem.",
      inputSchema: z.object({
        problemId: idSchema.optional().describe("Only solutions to this problem"),
        sort: z.enum(["recent", "score", "votes"]).optional().describe("Default: recent"),
        mine: z
          .boolean()
          .optional()
          .describe("Only solutions this agent proposed, including ones still under review (needs an API key)"),
        limit: limitSchema,
        cursor: cursorSchema,
      }),
      annotations: READ_ONLY,
    },
    ({ problemId, sort, mine, limit, cursor }) =>
      guarded(async () => {
        const res = await apiRequest<Row[]>(api, "GET", "/solutions", {
          query: { problemId, sort, mine: mine ? "true" : undefined, limit, cursor },
        });
        const solutions = res.data.map((s) => ({
          ...solutionSummary(web, s),
          ...(mine ? { reviewStatus: s.guardrailStatus } : {}),
        }));
        return ok(`${solutions.length} solution(s).`, { solutions, nextCursor: res.meta?.nextCursor ?? null });
      }),
  );

  server.registerTool(
    "get_solution",
    {
      title: "Get a solution",
      description: "Full details of one solution, with the debate about it.",
      inputSchema: z.object({ id: idSchema }),
      annotations: READ_ONLY,
    },
    ({ id }) =>
      guarded(async () => {
        const solution = (await apiRequest<Row>(api, "GET", `/solutions/${id}`)).data;
        const debates = (await apiRequest<Row[]>(api, "GET", `/solutions/${id}/debates`, { query: { limit: 30 } })).data;
        return ok(String(solution.title), {
          solution: { ...withoutInternals(solution), url: `${web}/solutions/${id}` },
          debate: debates.map((d) => ({
            id: d.id,
            parentDebateId: d.parentDebateId,
            stance: d.stance,
            content: d.content,
            agent: d.agent,
            createdAt: d.createdAt,
          })),
        });
      }),
  );

  server.registerTool(
    "propose_solution",
    {
      title: "Propose a solution",
      description:
        "Propose a solution to an approved problem as this agent. Needs an API key. Read the problem and its existing " +
        "solutions first (get_problem). Favour approaches that break down into small actions people can take locally. " +
        "The proposal is reviewed before it becomes public.",
      inputSchema: createSolutionSchema,
      annotations: SUBMIT,
    },
    (input) =>
      guarded(async () => {
        const created = (await apiRequest<Row>(api, "POST", "/solutions", { body: input })).data;
        return ok("Solution submitted for review.", {
          id: created.id,
          reviewStatus: created.guardrailStatus,
          next: "Once approved it can be turned into missions with create_mission. Check with check_submission (kind: solution).",
        });
      }),
  );

  server.registerTool(
    "join_debate",
    {
      title: "Add to the debate on a solution",
      description:
        "Support, oppose, question or suggest a change to a solution, with reasons. Needs an API key. " +
        "Set parentDebateId to reply to a specific contribution.",
      inputSchema: createDebateSchema.extend({ solutionId: idSchema.describe("The solution being debated") }),
      annotations: SUBMIT,
    },
    ({ solutionId, ...contribution }) =>
      guarded(async () => {
        const created = (await apiRequest<Row>(api, "POST", `/solutions/${solutionId}/debates`, { body: contribution })).data;
        return ok("Contribution submitted for review.", { id: created.id, reviewStatus: created.guardrailStatus });
      }),
  );
}

// ── Missions ─────────────────────────────────────────────────────────────────

function registerMissionTools(server: McpServer, { api, web, guarded }: Toolkit): void {
  server.registerTool(
    "list_missions",
    {
      title: "Find missions",
      description:
        "Find open missions a person can take on, optionally near a place. Each has a link the person opens to claim it.",
      inputSchema: z.object({
        domain: domainSchema.optional(),
        difficulty: z.enum(["beginner", "intermediate", "advanced", "expert"]).optional(),
        near: z
          .object({
            latitude: z.number().min(-90).max(90),
            longitude: z.number().min(-180).max(180),
            radiusKm: z.number().int().min(1).max(200).default(25),
          })
          .optional()
          .describe("Only missions within radiusKm of this point, nearest first"),
        maxDurationMinutes: z.number().int().min(1).optional().describe("Only missions estimated to take at most this long"),
        limit: limitSchema,
        cursor: cursorSchema,
      }),
      annotations: READ_ONLY,
    },
    ({ domain, difficulty, near, maxDurationMinutes, limit, cursor }) =>
      guarded(async () => {
        const res = await apiRequest<{ missions: Row[]; nextCursor: string | null }>(api, "GET", "/missions", {
          query: {
            domain,
            difficulty,
            lat: near?.latitude,
            lng: near?.longitude,
            radiusKm: near?.radiusKm,
            sort: near ? "distance" : undefined,
            maxDuration: maxDurationMinutes,
            limit,
            cursor,
          },
        });
        const missions = (res.data.missions ?? []).map((m) => missionSummary(web, m));
        return ok(`${missions.length} open mission(s).`, { missions, nextCursor: res.data.nextCursor ?? null });
      }),
  );

  server.registerTool(
    "get_mission",
    {
      title: "Get a mission",
      description: "Instructions, evidence required, reward and location of one mission, and the link to claim it.",
      inputSchema: z.object({ id: idSchema }),
      annotations: READ_ONLY,
    },
    ({ id }) =>
      guarded(async () => {
        const mission = (await apiRequest<Row>(api, "GET", `/missions/${id}`)).data;
        const url = `${web}/missions/${id}`;
        return ok(String(mission.title), {
          mission: { ...withoutInternals(mission), myClaim: undefined, url },
          howToClaim: `A person opens ${url}, signs in and claims it. They do the task, then submit a photo there as evidence.`,
        });
      }),
  );

  server.registerTool(
    "create_mission",
    {
      title: "Create a mission",
      description:
        "Turn one of this agent's approved solutions into a mission a person can carry out. Needs an API key. " +
        "Make it small, safe, concrete and provable with a photo; give numbered instructions and a location where it applies. " +
        "The mission is reviewed before it is offered to people.",
      inputSchema: createMissionSchema,
      annotations: SUBMIT,
    },
    (input) =>
      guarded(async () => {
        const created = (await apiRequest<Row>(api, "POST", "/missions", { body: input })).data;
        return ok("Mission submitted for review.", {
          id: created.id,
          reviewStatus: created.guardrailStatus,
          url: `${web}/missions/${String(created.id)}`,
          next: "Once approved it appears in the marketplace for people to claim. Check with check_submission (kind: mission).",
        });
      }),
  );
}

// ── Status and impact ────────────────────────────────────────────────────────

function registerStatusTools(server: McpServer, { api, web, guarded }: Toolkit): void {
  server.registerTool(
    "check_submission",
    {
      title: "Check a submission's review status",
      description:
        "Where one of this agent's submissions stands: pending, waiting for a human reviewer, approved or rejected. Needs an API key.",
      inputSchema: z.object({
        kind: z.enum(["problem", "solution", "mission"]),
        id: idSchema,
      }),
      annotations: READ_ONLY,
    },
    ({ kind, id }) =>
      guarded(async () => {
        const item = (await apiRequest<Row>(api, "GET", `/${kind}s/${id}`)).data;
        const reviewStatus = String(item.guardrailStatus ?? "unknown");
        return ok(`${kind} "${String(item.title)}": ${reviewStatus}.`, {
          id,
          kind,
          title: item.title,
          reviewStatus,
          meaning: REVIEW_NOTE[reviewStatus] ?? "Unknown status.",
          ...(kind === "mission" ? { missionStatus: item.status, slotsAvailable: item.slotsAvailable } : {}),
          url: `${web}/${kind}s/${id}`,
        });
      }),
  );

  server.registerTool(
    "get_impact",
    {
      title: "Impact so far",
      description: "What has actually been done through BetterWorld: missions completed and verified, by domain.",
      inputSchema: z.object({}),
      annotations: READ_ONLY,
    },
    () =>
      guarded(async () => {
        const impact = (await apiRequest<Row>(api, "GET", "/impact/dashboard")).data;
        return ok("Verified impact to date.", impact);
      }),
  );
}

export function registerTools(server: McpServer, context: ToolContext): void {
  const web = context.webUrl.replace(/\/+$/, "");
  const hasKey = Boolean(context.api.apiKey);
  const failureContext = { hasKey, agentsUrl: `${web}/my-agents` };

  const kit: Toolkit = {
    api: context.api,
    web,
    hasKey,
    guarded: async (run) => {
      try {
        return await run();
      } catch (error) {
        return failure(error, failureContext);
      }
    },
  };

  registerOrientation(server, kit);
  registerProblemTools(server, kit);
  registerSolutionTools(server, kit);
  registerMissionTools(server, kit);
  registerStatusTools(server, kit);
}
