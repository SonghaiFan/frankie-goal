#!/usr/bin/env node
/**
 * Minimal zero-dependency stdio MCP Server for Frankie Goal.
 * Exposes 4 clean CRUD tools (`read`, `create`, `update`, `delete`) over
 * `plan`, `chapter`, `step`, and `task` entities, reading and writing the
 * shared local `workspace.json` so external/local AI agents and the UI stay
 * synced in real time via SSE.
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
  createdAt?: number;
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

interface WorkspaceMutationEffect {
  id: string;
  at: number;
  op: "create" | "update";
  entity: "plan" | "chapter" | "step" | "task";
  planId?: string;
  phaseId?: string;
  stepId?: string;
  taskId?: string;
  date?: string;
}

interface WorkspaceFileSnapshot {
  version: 1;
  updatedAt: number;
  data: WorkspaceData;
  lastEffect?: WorkspaceMutationEffect;
}

type ToolArgs = Record<string, unknown>;
type ToolResult = { content: Array<{ type: "text"; text: string }>; isError?: boolean };

const ok = (payload: Record<string, unknown>): ToolResult => ({
  content: [{ type: "text", text: JSON.stringify(payload, null, 2) }],
});
const fail = (message: string): ToolResult => ({
  isError: true,
  content: [{ type: "text", text: message }],
});

function todayStr(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function isIsoDate(value: unknown): value is string {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value);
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
    // Missing or unreadable file -> empty workspace.
  }
  return { plans: [], tasks: [], coachThreads: [] };
}

async function writeWorkspace(
  data: WorkspaceData,
  effect?: Omit<WorkspaceMutationEffect, "id" | "at">,
): Promise<WorkspaceMutationEffect | undefined> {
  await mkdir(path.dirname(DATA_FILE), { recursive: true });
  const now = Date.now();
  const lastEffect: WorkspaceMutationEffect | undefined = effect
    ? { id: makeId("fx"), at: now, ...effect }
    : undefined;
  const snapshot: WorkspaceFileSnapshot = {
    version: 1,
    updatedAt: now,
    data,
    ...(lastEffect ? { lastEffect } : {}),
  };
  const tmpPath = `${DATA_FILE}.${process.pid}.${now}.tmp`;
  await writeFile(tmpPath, JSON.stringify(snapshot, null, 2), "utf8");
  await rename(tmpPath, DATA_FILE);
  return lastEffect;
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

function removeStepFromTree(
  steps: PlanStep[],
  stepId: string,
): { steps: PlanStep[]; removedIds: string[] } {
  const removedIds: string[] = [];
  const collectIds = (step: PlanStep) => {
    removedIds.push(step.id);
    for (const child of step.children ?? []) collectIds(child);
  };
  const walk = (list: PlanStep[]): PlanStep[] =>
    list.flatMap((step) => {
      if (step.id === stepId) {
        collectIds(step);
        return [];
      }
      if (step.children?.length) {
        return [{ ...step, children: walk(step.children) }];
      }
      return [step];
    });
  return { steps: walk(steps), removedIds };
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

function collectPhaseStepIds(phase: PlanPhase): Set<string> {
  const ids = new Set<string>();
  const walk = (steps: PlanStep[]) => {
    for (const s of steps) {
      ids.add(s.id);
      if (s.children?.length) walk(s.children);
    }
  };
  walk(phase.steps);
  return ids;
}

function buildStep(raw: Record<string, unknown>, isBreakable = true): PlanStep {
  return {
    id: makeId("step"),
    title: String(raw.title ?? "Untitled step").trim() || "Untitled step",
    description: String(raw.description ?? ""),
    ...(typeof raw.rationale === "string" && raw.rationale.trim() ? { rationale: raw.rationale.trim() } : {}),
    ...(typeof raw.kickoff === "string" && raw.kickoff.trim() ? { kickoff: raw.kickoff.trim() } : {}),
    estimatedDuration: String(raw.estimatedDuration ?? "20 min"),
    difficulty: (["Easy", "Medium", "Hard"].includes(String(raw.difficulty)) ? raw.difficulty : "Easy") as PlanStep["difficulty"],
    type: (["Research", "Action", "Milestone", "Preparation"].includes(String(raw.type)) ? raw.type : "Action") as PlanStep["type"],
    isBreakable,
  };
}

function buildPhase(
  raw: Record<string, unknown>,
  fallbackNumber: number,
  status: PlanPhase["status"],
  today: string,
): PlanPhase {
  const rawSteps = Array.isArray(raw.steps) ? raw.steps : [];
  return {
    id: makeId("phase"),
    title: String(raw.title ?? `Chapter ${fallbackNumber}`).trim() || `Chapter ${fallbackNumber}`,
    description: String(raw.description ?? ""),
    duration: String(raw.duration ?? ""),
    ...(typeof raw.outcome === "string" && raw.outcome.trim() ? { outcome: raw.outcome.trim() } : {}),
    status,
    ...(status === "current" ? { startedOn: today } : {}),
    steps: rawSteps.map((s) => buildStep(s as Record<string, unknown>, true)),
  };
}

function serializeStep(s: PlanStep): Record<string, unknown> {
  return {
    id: s.id,
    title: s.title,
    estimatedDuration: s.estimatedDuration,
    doneOn: s.doneOn ?? null,
    ...(s.kickoff ? { kickoff: s.kickoff } : {}),
    ...(s.children?.length ? { children: s.children.map(serializeStep) } : {}),
  };
}

const STEP_SCHEMA = {
  type: "object",
  required: ["title"],
  properties: {
    title: { type: "string" },
    description: { type: "string" },
    rationale: { type: "string" },
    kickoff: { type: "string", description: "Concrete 5-minute first move." },
    estimatedDuration: { type: "string", description: "e.g. '15 min' or '20 分钟'" },
    difficulty: { type: "string", enum: ["Easy", "Medium", "Hard"] },
    type: { type: "string", enum: ["Research", "Action", "Milestone", "Preparation"] },
  },
};

const CHAPTER_SCHEMA = {
  type: "object",
  required: ["title"],
  properties: {
    title: { type: "string" },
    description: { type: "string" },
    duration: { type: "string", description: "e.g. 'Week 1' or '3 天'" },
    outcome: { type: "string", description: "Clear observable pass criterion." },
    steps: { type: "array", items: STEP_SCHEMA },
  },
};

const TOOLS = [
  {
    name: "read",
    description:
      "Read the workspace: goals (plans), chapters (phases), steps (with IDs), and scheduled tasks. Call with no args for the full overview + today's tasks.",
    inputSchema: {
      type: "object",
      properties: {
        planId: { type: "string", description: "Optional: filter to one goal ID." },
        date: { type: "string", description: "Optional: YYYY-MM-DD (default today) or 'all' for every scheduled task." },
      },
      additionalProperties: false,
    },
  },
  {
    name: "create",
    description:
      "Create a new `plan`, append `chapter`(s) to a plan, add `step`(s) to a chapter or under a parent step (splitting), or schedule a `task` onto a day.",
    inputSchema: {
      type: "object",
      required: ["entity"],
      properties: {
        entity: { type: "string", enum: ["plan", "chapter", "step", "task"] },
        // Common references
        planId: { type: "string", description: "Target plan ID (for chapter, step, task)." },
        phaseId: { type: "string", description: "Target chapter ID (for adding top-level steps)." },
        parentStepId: { type: "string", description: "Target step ID (for splitting a step into child sub-steps)." },
        stepId: { type: "string", description: "Step ID to schedule (for entity='task')." },
        insertAfterPhaseId: { type: "string", description: "Optional phase ID to insert new chapter(s) after." },
        // Plan fields
        goal: { type: "string", description: "Short goal title (for entity='plan')." },
        summary: { type: "string", description: "One-sentence summary (for entity='plan')." },
        context: { type: "string", description: "User context/constraints (for entity='plan')." },
        motivationalQuote: { type: "string" },
        phases: { type: "array", items: CHAPTER_SCHEMA, description: "Chapters for entity='plan' or batch entity='chapter'." },
        // Single chapter or step shorthand fields
        title: { type: "string", description: "Shorthand title for creating a single chapter or step." },
        description: { type: "string" },
        duration: { type: "string" },
        outcome: { type: "string" },
        kickoff: { type: "string" },
        estimatedDuration: { type: "string" },
        difficulty: { type: "string", enum: ["Easy", "Medium", "Hard"] },
        type: { type: "string", enum: ["Research", "Action", "Milestone", "Preparation"] },
        steps: { type: "array", items: STEP_SCHEMA, description: "Steps for entity='step' or single chapter." },
        // Scheduling options
        scheduleNow: { type: "boolean", description: "For plan (default true) / chapter / step: schedule first step onto Today." },
        activate: { type: "boolean", description: "For chapter: force-open first added chapter as 'current' (auto-opens if no current chapter)." },
        date: { type: "string", description: "YYYY-MM-DD date for entity='task' (defaults to today)." },
        minutes: { type: "number", description: "Estimated minutes for entity='task'." },
      },
    },
  },
  {
    name: "update",
    description:
      "Update an existing `plan`, `chapter`, `step`, or `task`. Handles editing metadata, closing/reopening chapters (status='done'|'skipped'|'current'|'locked'), marking steps/tasks done or skipped, rescheduling tasks (`date`), and resetting a plan (`reset: true`).",
    inputSchema: {
      type: "object",
      required: ["entity"],
      properties: {
        entity: { type: "string", enum: ["plan", "chapter", "step", "task"] },
        planId: { type: "string" },
        phaseId: { type: "string" },
        stepId: { type: "string" },
        taskId: { type: "string" },
        // Plan fields
        goal: { type: "string" },
        summary: { type: "string" },
        context: { type: "string" },
        motivationalQuote: { type: "string" },
        reset: { type: "boolean", description: "For plan: reset progress and scheduled tasks back to Chapter 1." },
        // Chapter / step / task fields
        title: { type: "string" },
        description: { type: "string" },
        duration: { type: "string" },
        outcome: { type: "string" },
        kickoff: { type: "string" },
        estimatedDuration: { type: "string" },
        difficulty: { type: "string", enum: ["Easy", "Medium", "Hard"] },
        type: { type: "string", enum: ["Research", "Action", "Milestone", "Preparation"] },
        status: { type: "string", enum: ["locked", "current", "done", "skipped"], description: "For chapter: closing 'done'/'skipped' auto-opens the next locked chapter." },
        done: { type: "boolean", description: "For step or task: mark completed or reopen." },
        skipped: { type: "boolean", description: "For task: mark skipped or restore." },
        date: { type: "string", description: "For task: reschedule to YYYY-MM-DD." },
        minutes: { type: "number", description: "For task: update estimated minutes." },
      },
    },
  },
  {
    name: "delete",
    description:
      "Delete an existing `plan`, `chapter`, `step`, or `task` (and clean up its dependent scheduled tasks).",
    inputSchema: {
      type: "object",
      required: ["entity"],
      properties: {
        entity: { type: "string", enum: ["plan", "chapter", "step", "task"] },
        planId: { type: "string", description: "Required for plan, chapter, step." },
        phaseId: { type: "string", description: "Required for chapter." },
        stepId: { type: "string", description: "Required for step." },
        taskId: { type: "string", description: "Required for task." },
      },
    },
  },
];

const PROMPTS = [
  {
    name: "goal_coach",
    description: "Act as the Frankie Goal coach using the 4 CRUD tools (read, create, update, delete).",
    arguments: [],
  },
];

async function handleRead(args: ToolArgs, today: string): Promise<ToolResult> {
  const ws = await readWorkspace();
  const planFilter = typeof args.planId === "string" && args.planId.trim() ? args.planId.trim() : null;
  const dateFilter = typeof args.date === "string" && args.date.trim() ? args.date.trim() : today;
  const plans = planFilter ? ws.plans.filter((p) => p.id === planFilter) : ws.plans;
  const tasks = ws.tasks.filter((t) => {
    if (planFilter && t.planId !== planFilter) return false;
    if (dateFilter === "all") return true;
    return t.date === dateFilter;
  });

  return ok({
    today,
    planCount: plans.length,
    taskCount: tasks.length,
    plans: plans.map((p) => ({
      id: p.id,
      goal: p.goal,
      summary: p.summary,
      ...(p.context ? { context: p.context } : {}),
      scheduledOn: p.scheduledOn ?? null,
      phases: p.phases.map((ph) => ({
        id: ph.id,
        title: ph.title,
        duration: ph.duration,
        status: ph.status ?? "locked",
        outcome: ph.outcome ?? null,
        steps: ph.steps.map(serializeStep),
      })),
    })),
    tasks: tasks.map((t) => ({
      id: t.id,
      planId: t.planId,
      stepId: t.stepId,
      date: t.date,
      title: t.title,
      minutes: t.minutes,
      done: t.done,
      skipped: Boolean(t.skipped),
    })),
  });
}

async function handleCreate(args: ToolArgs, today: string): Promise<ToolResult> {
  const entity = String(args.entity ?? "");
  const ws = await readWorkspace();

  if (entity === "plan") {
    const goal = String(args.goal ?? "").trim();
    const summary = String(args.summary ?? "").trim();
    const rawPhases = Array.isArray(args.phases) ? args.phases : [];
    if (!goal || !rawPhases.length) {
      return fail("entity='plan' requires `goal` and at least one item in `phases`.");
    }

    const planId = makeId("plan");
    const phases = rawPhases.map((raw, idx) =>
      buildPhase(raw as Record<string, unknown>, idx + 1, idx === 0 ? "current" : "locked", today),
    );
    const plan: PlanResponse = {
      id: planId,
      goal,
      ...(typeof args.context === "string" && args.context.trim() ? { context: args.context.trim() } : {}),
      summary: summary || goal,
      motivationalQuote: String(args.motivationalQuote ?? "先做 5 分钟，动起来就算赢。"),
      createdAt: Date.now(),
      phases,
      ...(args.scheduleNow === false ? {} : { scheduledOn: today }),
    };

    ws.plans.unshift(plan);

    const firstStep = phases[0]?.steps[0];
    let firstTaskId: string | null = null;
    if (args.scheduleNow !== false && firstStep) {
      firstTaskId = makeId("task");
      ws.tasks.push({
        id: firstTaskId,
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

    await writeWorkspace(ws, {
      op: "create",
      entity: "plan",
      planId,
      phaseId: phases[0]?.id,
      stepId: firstStep?.id,
    });
    return ok({
      ok: true,
      entity: "plan",
      planId,
      goal: plan.goal,
      phaseIds: phases.map((ph) => ph.id),
      firstTaskId,
    });
  }

  if (entity === "chapter") {
    const planId = String(args.planId ?? "").trim();
    const rawPhases = Array.isArray(args.phases)
      ? args.phases
      : typeof args.title === "string" && args.title.trim()
        ? [args]
        : [];
    if (!planId || !rawPhases.length) {
      return fail("entity='chapter' requires `planId` and either `phases` or `title`.");
    }

    const plan = ws.plans.find((p) => p.id === planId);
    if (!plan) return fail(`Plan not found: ${planId}`);

    const hasCurrent = plan.phases.some((ph) => ph.status === "current");
    const shouldActivateFirst = args.activate === true || !hasCurrent;
    if (args.activate === true && hasCurrent) {
      for (const ph of plan.phases) {
        if (ph.status === "current") {
          ph.status = "done";
          ph.doneOn = today;
        }
      }
    }

    const baseNum = plan.phases.length;
    const added = rawPhases.map((raw, idx) =>
      buildPhase(
        raw as Record<string, unknown>,
        baseNum + idx + 1,
        shouldActivateFirst && idx === 0 ? "current" : "locked",
        today,
      ),
    );

    const insertAfterPhaseId = typeof args.insertAfterPhaseId === "string" ? args.insertAfterPhaseId.trim() : "";
    if (insertAfterPhaseId) {
      const idx = plan.phases.findIndex((ph) => ph.id === insertAfterPhaseId);
      if (idx === -1) return fail(`insertAfterPhaseId not found: ${insertAfterPhaseId}`);
      plan.phases.splice(idx + 1, 0, ...added);
    } else {
      plan.phases.push(...added);
    }

    let firstTaskId: string | null = null;
    const firstStep = added[0]?.steps[0];
    if (args.scheduleNow === true && firstStep) {
      if (!plan.scheduledOn) plan.scheduledOn = today;
      firstTaskId = makeId("task");
      ws.tasks.push({
        id: firstTaskId,
        planId,
        stepId: firstStep.id,
        chapterId: added[0].id,
        date: today,
        done: false,
        title: firstStep.title,
        description: firstStep.description,
        minutes: 15,
        kind: "session",
        completesStep: true,
      });
    }

    await writeWorkspace(ws, {
      op: "create",
      entity: "chapter",
      planId,
      phaseId: added[0]?.id,
      stepId: firstStep?.id,
    });
    return ok({
      ok: true,
      entity: "chapter",
      planId,
      chapters: added.map((ph) => ({
        id: ph.id,
        title: ph.title,
        status: ph.status,
        stepIds: ph.steps.map((s) => s.id),
      })),
      firstTaskId,
    });
  }

  if (entity === "step") {
    const planId = String(args.planId ?? "").trim();
    const phaseId = typeof args.phaseId === "string" ? args.phaseId.trim() : "";
    const parentStepId = typeof args.parentStepId === "string" ? args.parentStepId.trim() : "";
    const rawSteps = Array.isArray(args.steps)
      ? args.steps
      : typeof args.title === "string" && args.title.trim()
        ? [args]
        : [];
    if (!planId || (!phaseId && !parentStepId) || !rawSteps.length) {
      return fail("entity='step' requires `planId`, either `phaseId` or `parentStepId`, and `steps` (or `title`).");
    }

    const plan = ws.plans.find((p) => p.id === planId);
    if (!plan) return fail(`Plan not found: ${planId}`);

    if (parentStepId) {
      const hit = findStepInPlan(plan, parentStepId);
      if (!hit) return fail(`Parent step not found: ${parentStepId}`);
      const children = rawSteps.map((raw) => buildStep(raw as Record<string, unknown>, false));
      const existing = hit.step.children ?? [];
      plan.phases = plan.phases.map((ph) => {
        const mapped = mapStepInTree(ph.steps, parentStepId, (s) => ({
          ...s,
          children: [...existing, ...children],
        }));
        return mapped.found ? { ...ph, steps: mapped.steps } : ph;
      });
      // Replace any unstarted whole-step task with its finer pieces.
      if (!existing.length) {
        ws.tasks = ws.tasks.filter(
          (t) => !(t.planId === planId && t.stepId === parentStepId && !t.done && !t.skipped && !t.startedAt),
        );
      }
      let firstTaskId: string | null = null;
      if (args.scheduleNow === true && children[0]) {
        if (!plan.scheduledOn) plan.scheduledOn = today;
        firstTaskId = makeId("task");
        ws.tasks.push({
          id: firstTaskId,
          planId,
          stepId: children[0].id,
          chapterId: hit.phase.id,
          date: today,
          done: false,
          title: children[0].title,
          description: children[0].description,
          minutes: 15,
          kind: "session",
          completesStep: true,
        });
      }
      await writeWorkspace(ws, {
        op: "create",
        entity: "step",
        planId,
        phaseId: hit.phase.id,
        stepId: parentStepId,
      });
      return ok({
        ok: true,
        entity: "step",
        planId,
        parentStepId,
        stepIds: children.map((c) => c.id),
        firstTaskId,
      });
    }

    const phase = plan.phases.find((ph) => ph.id === phaseId);
    if (!phase) return fail(`Phase not found: ${phaseId}`);

    const newSteps = rawSteps.map((raw) => buildStep(raw as Record<string, unknown>, true));
    phase.steps.push(...newSteps);

    let firstTaskId: string | null = null;
    if (args.scheduleNow === true && newSteps[0]) {
      if (!plan.scheduledOn) plan.scheduledOn = today;
      firstTaskId = makeId("task");
      ws.tasks.push({
        id: firstTaskId,
        planId,
        stepId: newSteps[0].id,
        chapterId: phase.id,
        date: today,
        done: false,
        title: newSteps[0].title,
        description: newSteps[0].description,
        minutes: 15,
        kind: "session",
        completesStep: true,
      });
    }

    await writeWorkspace(ws, {
      op: "create",
      entity: "step",
      planId,
      phaseId,
      stepId: newSteps[0]?.id,
    });
    return ok({
      ok: true,
      entity: "step",
      planId,
      phaseId,
      stepIds: newSteps.map((s) => s.id),
      firstTaskId,
    });
  }

  if (entity === "task") {
    const planId = String(args.planId ?? "").trim();
    const stepId = String(args.stepId ?? "").trim();
    const targetDate = isIsoDate(args.date) ? args.date : today;
    const plan = ws.plans.find((p) => p.id === planId);
    const hit = plan ? findStepInPlan(plan, stepId) : null;
    if (!plan || !hit) return fail("entity='task' requires valid `planId` and `stepId`.");

    if (!plan.scheduledOn) plan.scheduledOn = today;
    const taskId = makeId("task");
    ws.tasks.push({
      id: taskId,
      planId,
      stepId,
      chapterId: hit.phase.id,
      date: targetDate,
      done: false,
      title: typeof args.title === "string" && args.title.trim() ? args.title.trim() : hit.step.title,
      description: hit.step.description,
      minutes: typeof args.minutes === "number" && args.minutes > 0 ? Math.min(480, Math.round(args.minutes)) : 15,
      kind: "session",
      completesStep: true,
    });
    await writeWorkspace(ws, {
      op: "create",
      entity: "task",
      planId,
      phaseId: hit.phase.id,
      stepId,
      taskId,
      date: targetDate,
    });
    return ok({ ok: true, entity: "task", taskId, date: targetDate });
  }

  return fail(`Unknown entity for create: ${entity}`);
}

async function handleUpdate(args: ToolArgs, today: string): Promise<ToolResult> {
  const entity = String(args.entity ?? "");
  const ws = await readWorkspace();

  if (entity === "plan") {
    const planId = String(args.planId ?? "").trim();
    const plan = ws.plans.find((p) => p.id === planId);
    if (!plan) return fail(`Plan not found: ${planId}`);

    if (typeof args.goal === "string" && args.goal.trim()) plan.goal = args.goal.trim();
    if (typeof args.summary === "string") plan.summary = args.summary.trim();
    if (typeof args.context === "string") plan.context = args.context.trim();
    if (typeof args.motivationalQuote === "string") plan.motivationalQuote = args.motivationalQuote.trim();
    if (args.reset === true) {
      const clearSteps = (steps: PlanStep[]): PlanStep[] =>
        steps.map((s) => {
          const next = { ...s };
          delete next.doneOn;
          if (next.children) next.children = clearSteps(next.children);
          return next;
        });
      plan.plannedThrough = undefined;
      plan.phases = plan.phases.map((ph, idx) => {
        const next: PlanPhase = {
          ...ph,
          status: idx === 0 ? "current" : "locked",
          steps: clearSteps(ph.steps),
        };
        delete next.doneOn;
        if (idx === 0) next.startedOn = today;
        else delete next.startedOn;
        return next;
      });
      ws.tasks = ws.tasks.filter((t) => t.planId !== planId);
    }

    await writeWorkspace(ws, {
      op: "update",
      entity: "plan",
      planId,
      phaseId: plan.phases.find((ph) => ph.status === "current")?.id ?? plan.phases[0]?.id,
    });
    return ok({ ok: true, entity: "plan", planId, goal: plan.goal, reset: args.reset === true });
  }

  if (entity === "chapter") {
    const planId = String(args.planId ?? "").trim();
    const phaseId = String(args.phaseId ?? "").trim();
    const plan = ws.plans.find((p) => p.id === planId);
    if (!plan) return fail(`Plan not found: ${planId}`);
    const idx = plan.phases.findIndex((ph) => ph.id === phaseId);
    if (idx === -1) return fail(`Phase not found: ${phaseId}`);

    const phase = plan.phases[idx];
    if (typeof args.title === "string" && args.title.trim()) phase.title = args.title.trim();
    if (typeof args.description === "string") phase.description = args.description;
    if (typeof args.duration === "string") phase.duration = args.duration;
    if (typeof args.outcome === "string") phase.outcome = args.outcome;

    let openedPhaseId: string | null = null;
    const status = args.status;
    if (status === "done" || status === "skipped") {
      const wasCurrent = phase.status === "current";
      phase.status = status;
      phase.doneOn = today;
      if (wasCurrent) {
        const nextLocked = plan.phases.find((ph, i) => i > idx && ph.status === "locked");
        if (nextLocked) {
          nextLocked.status = "current";
          nextLocked.startedOn = today;
          openedPhaseId = nextLocked.id;
        }
      }
    } else if (status === "current") {
      for (const other of plan.phases) {
        if (other.id !== phaseId && other.status === "current") {
          other.status = "locked";
        }
      }
      phase.status = "current";
      delete phase.doneOn;
      phase.startedOn = today;
    } else if (status === "locked") {
      phase.status = "locked";
      delete phase.doneOn;
    }

    await writeWorkspace(ws, {
      op: "update",
      entity: "chapter",
      planId,
      phaseId: openedPhaseId ?? phaseId,
    });
    return ok({ ok: true, entity: "chapter", planId, phaseId, status: phase.status, openedPhaseId });
  }

  if (entity === "step") {
    const planId = String(args.planId ?? "").trim();
    const stepId = String(args.stepId ?? "").trim();
    const plan = ws.plans.find((p) => p.id === planId);
    if (!plan) return fail(`Plan not found: ${planId}`);

    let found = false;
    plan.phases = plan.phases.map((ph) => {
      const mapped = mapStepInTree(ph.steps, stepId, (s) => {
        const next: PlanStep = { ...s };
        if (typeof args.title === "string" && args.title.trim()) next.title = args.title.trim();
        if (typeof args.description === "string") next.description = args.description;
        if (typeof args.kickoff === "string") next.kickoff = args.kickoff.trim() || undefined;
        if (typeof args.estimatedDuration === "string" && args.estimatedDuration.trim()) {
          next.estimatedDuration = args.estimatedDuration.trim();
        }
        if (["Easy", "Medium", "Hard"].includes(String(args.difficulty))) {
          next.difficulty = args.difficulty as PlanStep["difficulty"];
        }
        if (["Research", "Action", "Milestone", "Preparation"].includes(String(args.type))) {
          next.type = args.type as PlanStep["type"];
        }
        if (typeof args.done === "boolean") {
          if (args.done) next.doneOn = today;
          else delete next.doneOn;
        }
        return next;
      });
      if (mapped.found) {
        found = true;
        return { ...ph, steps: mapped.steps };
      }
      return ph;
    });
    if (!found) return fail(`Step not found: ${stepId}`);

    if (typeof args.done === "boolean") {
      for (const task of ws.tasks) {
        if (task.planId === planId && task.stepId === stepId && task.completesStep && !task.skipped) {
          task.done = args.done;
        }
      }
    }

    const hitPhaseId = findStepInPlan(plan, stepId)?.phase.id;
    await writeWorkspace(ws, {
      op: "update",
      entity: "step",
      planId,
      phaseId: hitPhaseId,
      stepId,
    });
    return ok({ ok: true, entity: "step", planId, stepId });
  }

  if (entity === "task") {
    const taskId = String(args.taskId ?? "").trim();
    const task = ws.tasks.find((t) => t.id === taskId);
    if (!task) return fail(`Task not found: ${taskId}`);

    if (args.date !== undefined) {
      if (!isIsoDate(args.date)) return fail("`date` must be YYYY-MM-DD.");
      task.date = args.date;
    }
    if (typeof args.title === "string" && args.title.trim()) task.title = args.title.trim();
    if (typeof args.minutes === "number" && args.minutes > 0) task.minutes = Math.min(480, Math.round(args.minutes));
    if (typeof args.skipped === "boolean") task.skipped = args.skipped;
    if (typeof args.done === "boolean") {
      task.done = args.done;
      if (args.done) task.skipped = false;
      const plan = ws.plans.find((p) => p.id === task.planId);
      if (plan && task.completesStep !== false) {
        plan.phases = plan.phases.map((ph) => {
          const mapped = mapStepInTree(ph.steps, task.stepId, (s) => {
            const next = { ...s };
            if (args.done) next.doneOn = today;
            else delete next.doneOn;
            return next;
          });
          return mapped.found ? { ...ph, steps: mapped.steps } : ph;
        });
      }
    }

    await writeWorkspace(ws, {
      op: "update",
      entity: "task",
      planId: task.planId,
      phaseId: task.chapterId,
      stepId: task.stepId,
      taskId,
      date: task.date,
    });
    return ok({ ok: true, entity: "task", taskId, date: task.date, done: task.done, skipped: Boolean(task.skipped) });
  }

  return fail(`Unknown entity for update: ${entity}`);
}

async function handleDelete(args: ToolArgs, today: string): Promise<ToolResult> {
  const entity = String(args.entity ?? "");
  const ws = await readWorkspace();

  if (entity === "plan") {
    const planId = String(args.planId ?? "").trim();
    const before = ws.plans.length;
    ws.plans = ws.plans.filter((p) => p.id !== planId);
    if (ws.plans.length === before) return fail(`Plan not found: ${planId}`);
    ws.tasks = ws.tasks.filter((t) => t.planId !== planId);
    await writeWorkspace(ws);
    return ok({ ok: true, entity: "plan", deletedId: planId });
  }

  if (entity === "chapter") {
    const planId = String(args.planId ?? "").trim();
    const phaseId = String(args.phaseId ?? "").trim();
    const plan = ws.plans.find((p) => p.id === planId);
    if (!plan) return fail(`Plan not found: ${planId}`);
    const idx = plan.phases.findIndex((ph) => ph.id === phaseId);
    if (idx === -1) return fail(`Phase not found: ${phaseId}`);

    const [removed] = plan.phases.splice(idx, 1);
    const stepIds = collectPhaseStepIds(removed);
    ws.tasks = ws.tasks.filter((t) => !(t.planId === planId && (t.chapterId === phaseId || stepIds.has(t.stepId))));

    if (removed.status === "current" && !plan.phases.some((ph) => ph.status === "current")) {
      const next = plan.phases.find((ph) => ph.status === "locked");
      if (next) {
        next.status = "current";
        next.startedOn = today;
      }
    }

    await writeWorkspace(ws);
    return ok({ ok: true, entity: "chapter", planId, deletedId: phaseId });
  }

  if (entity === "step") {
    const planId = String(args.planId ?? "").trim();
    const stepId = String(args.stepId ?? "").trim();
    const plan = ws.plans.find((p) => p.id === planId);
    if (!plan) return fail(`Plan not found: ${planId}`);

    const allRemoved = new Set<string>();
    plan.phases = plan.phases.map((ph) => {
      const res = removeStepFromTree(ph.steps, stepId);
      for (const id of res.removedIds) allRemoved.add(id);
      return { ...ph, steps: res.steps };
    });
    if (!allRemoved.size) return fail(`Step not found: ${stepId}`);

    ws.tasks = ws.tasks.filter((t) => !(t.planId === planId && allRemoved.has(t.stepId)));
    await writeWorkspace(ws);
    return ok({ ok: true, entity: "step", planId, deletedIds: Array.from(allRemoved) });
  }

  if (entity === "task") {
    const taskId = String(args.taskId ?? "").trim();
    const before = ws.tasks.length;
    ws.tasks = ws.tasks.filter((t) => t.id !== taskId);
    if (ws.tasks.length === before) return fail(`Task not found: ${taskId}`);
    await writeWorkspace(ws);
    return ok({ ok: true, entity: "task", deletedId: taskId });
  }

  return fail(`Unknown entity for delete: ${entity}`);
}

async function handleToolCall(name: string, args: ToolArgs): Promise<ToolResult> {
  const today = todayStr();
  if (name === "read") return handleRead(args, today);
  if (name === "create") return handleCreate(args, today);
  if (name === "update") return handleUpdate(args, today);
  if (name === "delete") return handleDelete(args, today);
  return fail(`Unknown tool: ${name}`);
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
  if (!method || id === undefined) return;

  try {
    if (method === "initialize") {
      send({
        jsonrpc: "2.0",
        id,
        result: {
          protocolVersion: "2024-11-05",
          capabilities: { tools: {}, prompts: {} },
          serverInfo: { name: "frankie-goal", version: "0.2.0" },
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
                text: "You are the Frankie Goal coach — sharp, commanding, playfully strict with a 'red paddle' attitude. Reply in the user's language (Simplified Chinese or English). You have 4 CRUD MCP tools: read, create, update, delete over entities plan, chapter, step, and task. Always call read first to inspect state, then use create/update/delete directly to keep the workspace in sync.",
              },
            },
          ],
        },
      });
      return;
    }

    send({ jsonrpc: "2.0", id, error: { code: -32601, message: `Method not found: ${method}` } });
  } catch (error) {
    send({
      jsonrpc: "2.0",
      id,
      error: { code: -32603, message: error instanceof Error ? error.message : "Internal MCP error" },
    });
  }
}

const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
rl.on("line", (line) => {
  const trimmed = line.trim();
  if (trimmed) void handleMessage(trimmed);
});
