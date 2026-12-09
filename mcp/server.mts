#!/usr/bin/env node
/**
 * Minimal zero-dependency stdio MCP Server for Frankie Goal.
 * Reads and writes the shared local `data/workspace.json` file so external AI
 * clients (Claude Code, Codex CLI, Gemini CLI, Claude Desktop) can directly
 * inspect and update goals while the Web UI syncs in real time via SSE.
 */
import crypto from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import readline from "node:readline";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(__dirname, "..");
const DATA_FILE = process.env.FRANKIE_GOAL_DATA_FILE
  ? path.resolve(process.env.FRANKIE_GOAL_DATA_FILE)
  : path.join(PROJECT_ROOT, "data", "workspace.json");

interface PlanStep {
  id: string;
  title: string;
  description: string;
  rationale?: string;
  kickoff?: string;
  estimatedDuration: string;
  difficulty: "Easy" | "Medium" | "Hard";
  type: "Research" | "Action" | "Milestone" | "Preparation";
  isBreakable: boolean;
  doneOn?: string;
  children?: PlanStep[];
}

interface PlanPhase {
  id: string;
  title: string;
  description: string;
  duration: string;
  steps: PlanStep[];
  outcome?: string;
  status?: "locked" | "current" | "done" | "skipped";
  startedOn?: string;
  doneOn?: string;
}

interface PlanResponse {
  id: string;
  goal: string;
  context?: string;
  summary: string;
  motivationalQuote: string;
  phases: PlanPhase[];
  scheduledOn?: string;
  plannedThrough?: string;
}

interface ScheduledTask {
  id: string;
  planId: string;
  stepId: string;
  date: string;
  done: boolean;
  startedAt?: string;
  title?: string;
  description?: string;
  minutes?: number;
  kind?: "session" | "occurrence";
  skipped?: boolean;
  chapterId?: string;
  completesStep?: boolean;
}

interface WorkspaceData {
  plans: PlanResponse[];
  tasks: ScheduledTask[];
  coachThreads: unknown[];
}

interface WorkspaceFileSnapshot {
  version: 1;
  updatedAt: number;
  data: WorkspaceData;
}

function todayStr(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function makeId(prefix: string): string {
  return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
}

async function readWorkspace(): Promise<WorkspaceData> {
  try {
    const raw = await readFile(DATA_FILE, "utf8");
    const parsed = JSON.parse(raw) as Partial<WorkspaceFileSnapshot>;
    if (parsed?.data && Array.isArray(parsed.data.plans) && Array.isArray(parsed.data.tasks)) {
      return {
        plans: parsed.data.plans,
        tasks: parsed.data.tasks,
        coachThreads: Array.isArray(parsed.data.coachThreads) ? parsed.data.coachThreads : [],
      };
    }
  } catch {
    // Missing or unreadable file -> return empty workspace.
  }
  return { plans: [], tasks: [], coachThreads: [] };
}

async function writeWorkspace(data: WorkspaceData): Promise<void> {
  await mkdir(path.dirname(DATA_FILE), { recursive: true });
  const snapshot: WorkspaceFileSnapshot = {
    version: 1,
    updatedAt: Date.now(),
    data,
  };
  const tmpPath = `${DATA_FILE}.${process.pid}.${Date.now()}.tmp`;
  await writeFile(tmpPath, JSON.stringify(snapshot, null, 2), "utf8");
  await rename(tmpPath, DATA_FILE);
}

function mapStepInTree(
  steps: PlanStep[],
  stepId: string,
  fn: (step: PlanStep) => PlanStep,
): { steps: PlanStep[]; found: boolean } {
  let found = false;
  const next = steps.map((step) => {
    if (step.id === stepId) {
      found = true;
      return fn(step);
    }
    if (step.children?.length) {
      const childRes = mapStepInTree(step.children, stepId, fn);
      if (childRes.found) {
        found = true;
        return { ...step, children: childRes.steps };
      }
    }
    return step;
  });
  return { steps: next, found };
}

function findStepInPlan(plan: PlanResponse, stepId: string): { phase: PlanPhase; step: PlanStep } | null {
  const walk = (steps: PlanStep[]): PlanStep | null => {
    for (const s of steps) {
      if (s.id === stepId) return s;
      if (s.children?.length) {
        const hit = walk(s.children);
        if (hit) return hit;
      }
    }
    return null;
  };
  for (const phase of plan.phases) {
    const hit = walk(phase.steps);
    if (hit) return { phase, step: hit };
  }
  return null;
}

const TOOLS = [
  {
    name: "get_workspace",
    description:
      "Read the user's current Frankie Goal workspace: all goals, chapters, steps (with IDs), and today's scheduled tasks.",
    inputSchema: {
      type: "object",
      properties: {},
      additionalProperties: false,
    },
  },
  {
    name: "create_plan",
    description:
      "Create a new goal plan in Frankie Goal with chapters and concrete steps. Chapter 1 is automatically opened as 'current' and the rest 'locked'.",
    inputSchema: {
      type: "object",
      required: ["goal", "summary", "phases"],
      properties: {
        goal: { type: "string", description: "Short goal title." },
        summary: { type: "string", description: "One-sentence summary of the plan." },
        motivationalQuote: { type: "string", description: "Optional brief encouragement." },
        scheduleNow: {
          type: "boolean",
          description: "If true (default), schedule the goal immediately so it appears in Today.",
        },
        phases: {
          type: "array",
          minItems: 1,
          items: {
            type: "object",
            required: ["title", "description", "duration", "steps"],
            properties: {
              title: { type: "string" },
              description: { type: "string" },
              duration: { type: "string", description: "e.g. '第 1 周' or '3 天'" },
              outcome: { type: "string", description: "Clear pass criterion for this chapter." },
              steps: {
                type: "array",
                items: {
                  type: "object",
                  required: ["title", "description", "estimatedDuration"],
                  properties: {
                    title: { type: "string" },
                    description: { type: "string" },
                    kickoff: { type: "string", description: "Concrete 5-minute first move." },
                    estimatedDuration: { type: "string", description: "e.g. '15 分钟' or '30 分钟'" },
                    difficulty: { type: "string", enum: ["Easy", "Medium", "Hard"] },
                    type: { type: "string", enum: ["Research", "Action", "Milestone", "Preparation"] },
                  },
                },
              },
            },
          },
        },
      },
    },
  },
  {
    name: "split_step",
    description:
      "Break an existing step into smaller 5–20 minute actionable child steps. Idempotent: refuses to overwrite if children already exist.",
    inputSchema: {
      type: "object",
      required: ["planId", "stepId", "children"],
      properties: {
        planId: { type: "string" },
        stepId: { type: "string" },
        children: {
          type: "array",
          minItems: 2,
          items: {
            type: "object",
            required: ["title", "description", "estimatedDuration"],
            properties: {
              title: { type: "string" },
              description: { type: "string" },
              kickoff: { type: "string" },
              estimatedDuration: { type: "string" },
              difficulty: { type: "string", enum: ["Easy", "Medium", "Hard"] },
              type: { type: "string", enum: ["Research", "Action", "Milestone", "Preparation"] },
            },
          },
        },
      },
    },
  },
  {
    name: "update_progress",
    description:
      "Manage today's list or progress: add a step to today ('add_today_task'), mark a task done ('complete_task'), skip a task ('skip_task'), or close a chapter ('close_chapter').",
    inputSchema: {
      type: "object",
      required: ["action"],
      properties: {
        action: {
          type: "string",
          enum: ["add_today_task", "complete_task", "skip_task", "close_chapter"],
        },
        planId: { type: "string", description: "Required for add_today_task and close_chapter." },
        stepId: { type: "string", description: "Required for add_today_task." },
        phaseId: { type: "string", description: "Required for close_chapter." },
        chapterOutcome: { type: "string", enum: ["done", "skipped"] },
        taskId: { type: "string", description: "Required for complete_task and skip_task." },
        minutes: { type: "number", description: "Optional estimated minutes for add_today_task." },
      },
    },
  },
];

const PROMPTS = [
  {
    name: "goal_coach",
    description: "Act as the Frankie Goal coach: small 5–15 min actionable steps, chapter-by-chapter progression.",
    arguments: [],
  },
];

type ToolArgs = Record<string, unknown>;

async function handleToolCall(name: string, args: ToolArgs): Promise<{ content: Array<{ type: "text"; text: string }>; isError?: boolean }> {
  const today = todayStr();

  if (name === "get_workspace") {
    const ws = await readWorkspace();
    const todayTasks = ws.tasks.filter((t) => t.date === today);
    const summary = {
      today,
      planCount: ws.plans.length,
      todayTaskCount: todayTasks.length,
      plans: ws.plans.map((p) => ({
        id: p.id,
        goal: p.goal,
        summary: p.summary,
        scheduledOn: p.scheduledOn ?? null,
        phases: p.phases.map((ph) => ({
          id: ph.id,
          title: ph.title,
          status: ph.status ?? "locked",
          outcome: ph.outcome ?? null,
          steps: ph.steps.map((s) => ({
            id: s.id,
            title: s.title,
            estimatedDuration: s.estimatedDuration,
            doneOn: s.doneOn ?? null,
            children: s.children?.map((c) => ({
              id: c.id,
              title: c.title,
              estimatedDuration: c.estimatedDuration,
              doneOn: c.doneOn ?? null,
            })),
          })),
        })),
      })),
      todayTasks: todayTasks.map((t) => ({
        id: t.id,
        planId: t.planId,
        stepId: t.stepId,
        title: t.title,
        minutes: t.minutes,
        done: t.done,
        skipped: Boolean(t.skipped),
      })),
    };
    return { content: [{ type: "text", text: JSON.stringify(summary, null, 2) }] };
  }

  if (name === "create_plan") {
    const goal = String(args.goal ?? "").trim();
    const summary = String(args.summary ?? "").trim();
    const rawPhases = Array.isArray(args.phases) ? args.phases : [];
    if (!goal || !rawPhases.length) {
      return { isError: true, content: [{ type: "text", text: "goal and at least one phase are required." }] };
    }

    const planId = makeId("plan");
    const phases: PlanPhase[] = rawPhases.map((rawPhase, idx) => {
      const ph = rawPhase as Record<string, unknown>;
      const rawSteps = Array.isArray(ph.steps) ? ph.steps : [];
      const steps: PlanStep[] = rawSteps.map((rawStep) => {
        const st = rawStep as Record<string, unknown>;
        return {
          id: makeId("step"),
          title: String(st.title ?? "未命名步骤"),
          description: String(st.description ?? ""),
          ...(st.kickoff ? { kickoff: String(st.kickoff) } : {}),
          estimatedDuration: String(st.estimatedDuration ?? "20 分钟"),
          difficulty: (["Easy", "Medium", "Hard"].includes(String(st.difficulty)) ? st.difficulty : "Easy") as PlanStep["difficulty"],
          type: (["Research", "Action", "Milestone", "Preparation"].includes(String(st.type)) ? st.type : "Action") as PlanStep["type"],
          isBreakable: true,
        };
      });
      return {
        id: makeId("phase"),
        title: String(ph.title ?? `第 ${idx + 1} 章`),
        description: String(ph.description ?? ""),
        duration: String(ph.duration ?? "1 周"),
        ...(ph.outcome ? { outcome: String(ph.outcome) } : {}),
        status: idx === 0 ? "current" : "locked",
        ...(idx === 0 ? { startedOn: today } : {}),
        steps,
      };
    });

    const plan: PlanResponse = {
      id: planId,
      goal,
      summary: summary || goal,
      motivationalQuote: String(args.motivationalQuote ?? "先做 5 分钟，动起来就算赢。"),
      phases,
      ...(args.scheduleNow === false ? {} : { scheduledOn: today }),
    };

    const ws = await readWorkspace();
    ws.plans.unshift(plan);

    // Automatically put the first step of chapter 1 into Today if scheduleNow !== false.
    const firstStep = phases[0]?.steps[0];
    let createdTaskId: string | null = null;
    if (args.scheduleNow !== false && firstStep) {
      createdTaskId = makeId("task");
      ws.tasks.push({
        id: createdTaskId,
        planId,
        stepId: firstStep.id,
        chapterId: phases[0].id,
        date: today,
        done: false,
        title: firstStep.title,
        description: firstStep.description,
        minutes: 15,
        kind: "session",
        completesStep: true,
      });
    }

    await writeWorkspace(ws);
    return {
      content: [
        {
          type: "text",
          text: JSON.stringify(
            {
              ok: true,
              planId,
              goal: plan.goal,
              phaseCount: phases.length,
              firstTaskId: createdTaskId,
            },
            null,
            2,
          ),
        },
      ],
    };
  }

  if (name === "split_step") {
    const planId = String(args.planId ?? "");
    const stepId = String(args.stepId ?? "");
    const rawChildren = Array.isArray(args.children) ? args.children : [];
    if (!planId || !stepId || rawChildren.length < 2) {
      return { isError: true, content: [{ type: "text", text: "planId, stepId, and at least 2 children are required." }] };
    }

    const ws = await readWorkspace();
    const plan = ws.plans.find((p) => p.id === planId);
    if (!plan) {
      return { isError: true, content: [{ type: "text", text: `Plan not found: ${planId}` }] };
    }
    const existing = findStepInPlan(plan, stepId);
    if (!existing) {
      return { isError: true, content: [{ type: "text", text: `Step not found: ${stepId}` }] };
    }
    if (existing.step.children?.length) {
      return {
        content: [{ type: "text", text: JSON.stringify({ ok: true, skipped: true, reason: "Step already has children." }) }],
      };
    }

    const children: PlanStep[] = rawChildren.map((raw) => {
      const c = raw as Record<string, unknown>;
      return {
        id: makeId("step"),
        title: String(c.title ?? "子步骤"),
        description: String(c.description ?? ""),
        ...(c.kickoff ? { kickoff: String(c.kickoff) } : {}),
        estimatedDuration: String(c.estimatedDuration ?? "10 分钟"),
        difficulty: (["Easy", "Medium", "Hard"].includes(String(c.difficulty)) ? c.difficulty : "Easy") as PlanStep["difficulty"],
        type: (["Research", "Action", "Milestone", "Preparation"].includes(String(c.type)) ? c.type : "Action") as PlanStep["type"],
        isBreakable: false,
      };
    });

    plan.phases = plan.phases.map((ph) => {
      const mapped = mapStepInTree(ph.steps, stepId, (s) => ({ ...s, children }));
      return mapped.found ? { ...ph, steps: mapped.steps } : ph;
    });
    ws.tasks = ws.tasks.filter(
      (t) => !(t.planId === planId && t.stepId === stepId && !t.done && !t.skipped && !t.startedAt),
    );

    await writeWorkspace(ws);
    return {
      content: [
        {
          type: "text",
          text: JSON.stringify({ ok: true, planId, stepId, childIds: children.map((c) => c.id) }, null, 2),
        },
      ],
    };
  }

  if (name === "update_progress") {
    const action = String(args.action ?? "");
    const ws = await readWorkspace();

    if (action === "add_today_task") {
      const planId = String(args.planId ?? "");
      const stepId = String(args.stepId ?? "");
      const plan = ws.plans.find((p) => p.id === planId);
      const hit = plan ? findStepInPlan(plan, stepId) : null;
      if (!plan || !hit) {
        return { isError: true, content: [{ type: "text", text: "Valid planId and stepId are required." }] };
      }
      const taskId = makeId("task");
      ws.tasks.push({
        id: taskId,
        planId,
        stepId,
        chapterId: hit.phase.id,
        date: today,
        done: false,
        title: hit.step.title,
        description: hit.step.description,
        minutes: typeof args.minutes === "number" ? args.minutes : 15,
        kind: "session",
        completesStep: true,
      });
      await writeWorkspace(ws);
      return { content: [{ type: "text", text: JSON.stringify({ ok: true, taskId, date: today }) }] };
    }

    if (action === "complete_task" || action === "skip_task") {
      const taskId = String(args.taskId ?? "");
      const task = ws.tasks.find((t) => t.id === taskId);
      if (!task) {
        return { isError: true, content: [{ type: "text", text: `Task not found: ${taskId}` }] };
      }
      if (action === "complete_task") {
        task.done = true;
        task.skipped = false;
        const plan = ws.plans.find((p) => p.id === task.planId);
        if (plan) {
          plan.phases = plan.phases.map((ph) => {
            const mapped = mapStepInTree(ph.steps, task.stepId, (s) => ({ ...s, doneOn: today }));
            return mapped.found ? { ...ph, steps: mapped.steps } : ph;
          });
        }
      } else {
        task.skipped = true;
      }
      await writeWorkspace(ws);
      return { content: [{ type: "text", text: JSON.stringify({ ok: true, taskId, action }) }] };
    }

    if (action === "close_chapter") {
      const planId = String(args.planId ?? "");
      const phaseId = String(args.phaseId ?? "");
      const outcome = args.chapterOutcome === "skipped" ? "skipped" : "done";
      const plan = ws.plans.find((p) => p.id === planId);
      if (!plan) {
        return { isError: true, content: [{ type: "text", text: `Plan not found: ${planId}` }] };
      }
      const idx = plan.phases.findIndex((ph) => ph.id === phaseId);
      if (idx === -1) {
        return { isError: true, content: [{ type: "text", text: `Phase not found: ${phaseId}` }] };
      }
      plan.phases[idx] = { ...plan.phases[idx], status: outcome, doneOn: today };
      const nextLocked = plan.phases.find((ph, i) => i > idx && ph.status === "locked");
      if (nextLocked) {
        nextLocked.status = "current";
        nextLocked.startedOn = today;
      }
      await writeWorkspace(ws);
      return {
        content: [
          {
            type: "text",
            text: JSON.stringify({ ok: true, closedPhaseId: phaseId, openedPhaseId: nextLocked?.id ?? null }),
          },
        ],
      };
    }

    return { isError: true, content: [{ type: "text", text: `Unknown action: ${action}` }] };
  }

  return { isError: true, content: [{ type: "text", text: `Unknown tool: ${name}` }] };
}

function send(msg: Record<string, unknown>) {
  process.stdout.write(`${JSON.stringify(msg)}\n`);
}

async function handleMessage(raw: string) {
  let req: { jsonrpc?: string; id?: string | number | null; method?: string; params?: Record<string, unknown> };
  try {
    req = JSON.parse(raw);
  } catch {
    return;
  }

  const { id, method, params } = req;
  if (!method) return;

  // Notifications have no id and expect no response.
  if (id === undefined) return;

  try {
    if (method === "initialize") {
      send({
        jsonrpc: "2.0",
        id,
        result: {
          protocolVersion: "2024-11-05",
          capabilities: {
            tools: {},
            prompts: {},
          },
          serverInfo: {
            name: "frankie-goal",
            version: "0.1.0",
          },
        },
      });
      return;
    }

    if (method === "ping") {
      send({ jsonrpc: "2.0", id, result: {} });
      return;
    }

    if (method === "tools/list") {
      send({ jsonrpc: "2.0", id, result: { tools: TOOLS } });
      return;
    }

    if (method === "tools/call") {
      const toolName = String(params?.name ?? "");
      const toolArgs = (params?.arguments ?? {}) as ToolArgs;
      const result = await handleToolCall(toolName, toolArgs);
      send({ jsonrpc: "2.0", id, result });
      return;
    }

    if (method === "prompts/list") {
      send({ jsonrpc: "2.0", id, result: { prompts: PROMPTS } });
      return;
    }

    if (method === "prompts/get") {
      send({
        jsonrpc: "2.0",
        id,
        result: {
          description: "Frankie Goal coach instructions",
          messages: [
            {
              role: "user",
              content: {
                type: "text",
                text: "你是 Frankie Goal 的目标教练。先调用 get_workspace 了解用户当前状态；拆解目标时遵循小而美原则：只展开当前章节、每个动作控制在 5-20 分钟内、给出具体的 5 分钟起步动作，并直接通过 MCP 工具写入结果。",
              },
            },
          ],
        },
      });
      return;
    }

    send({
      jsonrpc: "2.0",
      id,
      error: { code: -32601, message: `Method not found: ${method}` },
    });
  } catch (error) {
    send({
      jsonrpc: "2.0",
      id,
      error: {
        code: -32603,
        message: error instanceof Error ? error.message : "Internal MCP error",
      },
    });
  }
}

const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
rl.on("line", (line) => {
  const trimmed = line.trim();
  if (trimmed) void handleMessage(trimmed);
});
