/**
 * Chapters, the checkpoint tree, and days. See docs/planning-model.md.
 *
 * A goal is a path of chapters; only the current chapter is open. A checkpoint can be split into an ordered list
 * of smaller checkpoints, again and again, until every leaf is one sitting (≤ 1 hour). Planning is splitting:
 * a day's list is simply the next leaves of the current chapter, in order, up to the day's budget, plus the
 * repeat runs due that day. Only the AI splits; order, budget, carry-over and repeats are decided here.
 */
import type { Pace, PlanPhase, PlanResponse, PlanStep } from "../features/goals/types";
import type { ScheduledTask } from "./goal-data";
import { localDate, parseLocalDate } from "./goal-data.ts";
import { addDays, effortMinutes, habitProgress, minutesFromText, parseFrequency, ruleDates, seriesKey, stepKind, targetCount } from "./scheduler.ts";
import { defaultPace } from "./defaults.ts";

export const ALL_DAYS = [1, 2, 3, 4, 5, 6, 0];
export const DEFAULT_PACE: Pace = { dailyMinutes: 30, weekdays: ALL_DAYS };
/** Carried this many days → moved to the end and asked about. */
export const STALE_DAYS = 3;
/** A leaf is one sitting: at most this many minutes. */
export const LEAF_MINUTES = 60;
/** Splitting stops here even if the AI keeps estimating big pieces. */
export const MAX_DEPTH = 4;

const daysBetween = (a: string, b: string) => Math.round((parseLocalDate(b).getTime() - parseLocalDate(a).getTime()) / 86400000);
const weekday = (d: string) => parseLocalDate(d).getDay();

// ---------------------------------------------------------------------------
// The checkpoint tree

export const isHabit = (step: PlanStep) => stepKind(step) === "habit";
const work = (steps: PlanStep[] | undefined) => (steps ?? []).filter((s) => !isHabit(s));

/** Cleared: marked done, or every piece it was split into is cleared. Repeats never block. */
export function isCleared(step: PlanStep): boolean {
  if (step.doneOn) return true;
  const kids = work(step.children);
  return kids.length > 0 && kids.every(isCleared);
}

/** Too big for one sitting and not split yet. Unknown effort counts as big. */
export const needsSplit = (step: PlanStep, depth: number) =>
  !isHabit(step) && !step.children?.length && depth < MAX_DEPTH && (effortMinutes(step.estimatedDuration) ?? Infinity) > LEAF_MINUTES;

/** Minutes a leaf takes on a day's list. */
export const leafMinutes = (step: PlanStep) => Math.min(LEAF_MINUTES, effortMinutes(step.estimatedDuration) ?? 30);

/** Every step under `steps`, depth-first, with its depth (top-level checkpoints are depth 0). */
export function* walk(steps: PlanStep[], depth = 0): Generator<{ step: PlanStep; depth: number }> {
  for (const step of steps) {
    yield { step, depth };
    if (step.children) yield* walk(step.children, depth + 1);
  }
}

/** The chapter and the chain of steps from a top-level checkpoint down to `stepId`. */
export function findPath(plan: PlanResponse, stepId: string): { phase: PlanPhase; path: PlanStep[] } | undefined {
  const search = (steps: PlanStep[], trail: PlanStep[]): PlanStep[] | undefined => {
    for (const s of steps) {
      if (s.id === stepId) return [...trail, s];
      const hit = s.children && search(s.children, [...trail, s]);
      if (hit) return hit;
    }
  };
  for (const phase of plan.phases) {
    const path = search(phase.steps, []);
    if (path) return { phase, path };
  }
}

/** Replace one step anywhere in the tree. */
export function mapTree(plan: PlanResponse, stepId: string, fn: (s: PlanStep) => PlanStep): PlanResponse {
  const map = (steps: PlanStep[]): PlanStep[] => steps.map((s) => (s.id === stepId ? fn(s) : s.children ? { ...s, children: map(s.children) } : s));
  return { ...plan, phases: plan.phases.map((ph) => ({ ...ph, steps: map(ph.steps) })) };
}

/** Update a checkpoint and its scheduled completion rows in the same store change. */
export function checkpointCompletion(plans: PlanResponse[], tasks: ScheduledTask[], planId: string, stepId: string, done: boolean, today: string) {
  const plan = plans.find(p => p.id === planId);
  const path = plan && findPath(plan, stepId)?.path;
  if (!plan || !path) return { plans, tasks };
  const affected = new Set<string>();
  function mark(step: PlanStep): PlanStep {
    if (isHabit(step)) return step;
    affected.add(step.id);
    const updated = { ...step };
    if (done) updated.doneOn ??= today;
    else delete updated.doneOn;
    if (step.children) updated.children = step.children.map(mark);
    return updated;
  }
  let updated = mapTree(plan, stepId, mark);
  if (!done) {
    for (const ancestor of path.slice(0, -1)) {
      affected.add(ancestor.id);
      if (ancestor.doneOn) updated = mapTree(updated, ancestor.id, step => {
        const reopened = { ...step };
        delete reopened.doneOn;
        return reopened;
      });
    }
  }
  return {
    plans: plans.map(p => p === plan ? updated : p),
    tasks: tasks.map(t => t.planId === planId && affected.has(t.stepId) && t.completesStep && !t.skipped && t.done !== done
      ? { ...t, done } : t),
  };
}

/** Leaves under a step (the step itself if it is not split), for "3/7" style progress. */
export function leavesOf(step: PlanStep): PlanStep[] {
  return step.children?.length ? work(step.children).flatMap(leavesOf) : isHabit(step) ? [] : [step];
}

// ---------------------------------------------------------------------------
// Chapters

/** Checkpoints are the top-level non-repeat steps; a chapter is passed when all are cleared. */
export const checkpoints = (phase: PlanPhase) => work(phase.steps);
export const chapterCleared = (phase: PlanPhase) => {
  const c = checkpoints(phase);
  return c.length > 0 && c.every(isCleared);
};

export const currentChapter = (plan: PlanResponse) => plan.phases.find((p) => p.status === "current");
/** The next chapter that is still locked, after `phaseId` (or after the current one). */
export function nextLocked(plan: PlanResponse, phaseId?: string) {
  const from = plan.phases.findIndex((p) => p.id === (phaseId ?? currentChapter(plan)?.id));
  return plan.phases.slice(from + 1).find((p) => p.status === "locked");
}

export interface ChapterProgress {
  cleared: number;
  total: number;
  /** Days with at least one item of this chapter done. */
  days: number;
  estimatedDays?: number;
}
export function chapterProgress(plan: PlanResponse, phase: PlanPhase, tasks: ScheduledTask[]): ChapterProgress {
  const c = checkpoints(phase);
  const ids = new Set([...walk(phase.steps)].map((w) => w.step.id));
  const days = new Set(tasks.filter((t) => t.planId === plan.id && t.done && (t.chapterId === phase.id || ids.has(t.stepId))).map((t) => t.date));
  return { cleared: c.filter(isCleared).length, total: c.length, days: days.size, estimatedDays: phase.estimatedDays };
}

// ---------------------------------------------------------------------------
// Carry-over (runs once a day)

/** Unfinished items from earlier days move to today; a missed repeat run is skipped (the repeat is topped up by habitsDue). */
export function carryOver(tasks: ScheduledTask[], today: string) {
  const carried: string[] = [], skipped: string[] = [];
  const next = tasks.map((t) => {
    if (t.done || t.skipped || t.date >= today) return t;
    if (t.kind === "occurrence") {
      skipped.push(t.id);
      return { ...t, skipped: true };
    }
    carried.push(t.id);
    return { ...t, date: today, carriedFrom: t.carriedFrom ?? t.date };
  });
  return { tasks: next, carried, skipped };
}

// ---------------------------------------------------------------------------
// Repeats

/**
 * Repeats due on `date`, at any depth. Repeats of open or passed chapters keep going until done in full:
 * a missed run is made up after the rule's last date, on days the rule allows.
 */
export function habitsDue(plan: PlanResponse, date: string, tasks: ScheduledTask[]) {
  const due: { phase: PlanPhase; step: PlanStep }[] = [];
  for (const phase of plan.phases) {
    if (phase.status === "locked" || phase.status === "skipped") continue;
    for (const { step } of walk(phase.steps)) {
      const rule = step.recurrence;
      if (!rule || !isHabit(step) || date < rule.start) continue;
      const series = seriesKey(plan.id, step.id);
      if (tasks.some((t) => t.seriesId === series && (t.occurrence ?? t.date) === date)) continue;
      if (habitProgress(rule, tasks, series).done >= targetCount(rule)) continue;
      const dates = ruleDates(rule);
      const last = dates.at(-1);
      const inRule = dates.includes(date);
      const makeUp = last !== undefined && date > last && (
        rule.weekdays?.length ? rule.weekdays.includes(weekday(date)) :
        rule.every === "day" ? daysBetween(rule.start, date) % (rule.interval ?? 1) === 0 : true);
      if (inRule || makeUp) due.push({ phase, step });
    }
  }
  return due;
}

/** Repeats of this goal that are still running, with progress and the next day they come up. */
export function activeRepeats(plan: PlanResponse, tasks: ScheduledTask[], today: string) {
  const out: { step: PlanStep; done: number; target: number; next?: string; today?: ScheduledTask }[] = [];
  for (const phase of plan.phases) {
    if (phase.status === "locked" || phase.status === "skipped") continue;
    for (const { step } of walk(phase.steps)) {
      const rule = step.recurrence;
      if (!rule || !isHabit(step)) continue;
      const series = seriesKey(plan.id, step.id);
      const { done } = habitProgress(rule, tasks, series);
      const target = targetCount(rule);
      if (done >= target) continue;
      const run = tasks.find((t) => t.seriesId === series && t.date === today);
      let next: string | undefined;
      for (let i = run ? 1 : 0; i < 60 && !next; i++) {
        const d = addDays(today, i);
        if (habitsDue(plan, d, tasks).some((h) => h.step.id === step.id)) next = d;
      }
      out.push({ step, done, target, next, today: run });
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// A day

const minutesOf = (t: { minutes?: number }) => t.minutes ?? 30;

/** Display order: carried first (oldest first), then the day's own order; stale leftovers last. */
export function byDayOrder(date: string) {
  const rank = (t: ScheduledTask) => (isStale(t, date) ? 2 : t.carriedFrom ? 0 : 1);
  return (a: ScheduledTask, b: ScheduledTask) =>
    rank(a) - rank(b) || (a.carriedFrom ?? "").localeCompare(b.carriedFrom ?? "") || (a.order ?? 0) - (b.order ?? 0);
}
export const isStale = (t: ScheduledTask, date: string) => Boolean(t.carriedFrom) && !t.done && daysBetween(t.carriedFrom!, date) >= STALE_DAYS;

export const dayItems = (tasks: ScheduledTask[], date: string, planId?: string) =>
  tasks.filter((t) => t.date === date && (!planId || t.planId === planId)).sort(byDayOrder(date));

/** Minutes left for new leaves: the day's budget minus leftovers and repeat runs already there or due. */
export function freshBudget(plan: PlanResponse, tasks: ScheduledTask[], date: string) {
  const pace = plan.pace ?? DEFAULT_PACE;
  const taken = dayItems(tasks, date, plan.id).filter((t) => !t.done && !t.skipped && !isStale(t, date)).reduce((n, t) => n + minutesOf(t), 0);
  const habits = habitsDue(plan, date, tasks).reduce((n, h) => n + (h.step.recurrence?.minutes ?? 0), 0);
  return Math.max(10, pace.dailyMinutes - taken - habits);
}

/**
 * The next leaves of the current chapter, in order, up to `budget` minutes (always at least one).
 * Leaves already on some day's list (unchecked) are skipped. If a step that is still too big comes first,
 * it is returned as `blocked`: split it, then ask again. With `unsplitAsLeaf` (no AI) it counts as a leaf.
 */
export function nextLeaves(plan: PlanResponse, tasks: ScheduledTask[], budget: number, opts: { unsplitAsLeaf?: boolean } = {}) {
  const chapter = currentChapter(plan);
  const leaves: PlanStep[] = [];
  let blocked: PlanStep | undefined, total = 0, stop = false;
  if (!chapter) return { leaves, blocked };
  const pending = new Set(tasks.filter((t) => t.planId === plan.id && !t.done && !t.skipped).map((t) => t.stepId));
  const visit = (steps: PlanStep[], depth: number) => {
    for (const step of steps) {
      if (stop) return;
      if (isHabit(step) || isCleared(step)) continue;
      if (step.children?.length) { visit(step.children, depth + 1); continue; }
      if (pending.has(step.id)) continue;
      if (needsSplit(step, depth) && !opts.unsplitAsLeaf) { blocked = step; stop = true; return; }
      leaves.push(step);
      total += leafMinutes(step);
      if (total >= budget) { stop = true; return; }
    }
  };
  visit(chapter.steps, 0);
  return { leaves, blocked };
}

/** Has this goal's list for `date` been settled already? */
export function dayPlanned(plan: PlanResponse, tasks: ScheduledTask[], date: string) {
  return (plan.plannedThrough ?? "") >= date || tasks.some((t) => t.planId === plan.id && t.date === date && !t.seriesId && !t.carriedFrom);
}

/** Only top-level goals go into the plan; a goal stays an overview until sent there. */
export const inPlan = (plan: PlanResponse, tasks: ScheduledTask[]) =>
  Boolean(plan.scheduledOn || plan.plannedThrough) || tasks.some((t) => t.planId === plan.id);

/** Is there anything to plan for this goal on `date`? */
export function needsPlanning(plan: PlanResponse, tasks: ScheduledTask[], date: string) {
  const chapter = currentChapter(plan);
  if (!chapter || !inPlan(plan, tasks) || dayPlanned(plan, tasks, date)) return false;
  return checkpoints(chapter).some((s) => !isCleared(s)) || habitsDue(plan, date, tasks).length > 0;
}
export const restDay = (plan: PlanResponse, date: string) => !(plan.pace ?? DEFAULT_PACE).weekdays.includes(weekday(date));

/** The new entries for one goal's day: the given leaves (each checks off its own leaf), then today's repeat runs. */
export function assembleDay(
  plan: PlanResponse,
  tasks: ScheduledTask[],
  date: string,
  leaves: PlanStep[],
  newId: () => string = () => crypto.randomUUID(),
): ScheduledTask[] {
  const existing = dayItems(tasks, date, plan.id);
  let order = existing.reduce((n, t) => Math.max(n, (t.order ?? 0) + 1), 0);
  const items: ScheduledTask[] = leaves.map((leaf) => ({
    id: newId(), planId: plan.id, stepId: leaf.id, date, done: false, kind: "session",
    title: leaf.title, ...(leaf.description ? { description: leaf.description } : {}),
    minutes: leafMinutes(leaf), completesStep: true, chapterId: findPath(plan, leaf.id)?.phase.id, order: order++,
  }));
  const runs: ScheduledTask[] = habitsDue(plan, date, tasks).map(({ phase, step }) => ({
    id: newId(), planId: plan.id, stepId: step.id, date, done: false, kind: "occurrence",
    seriesId: seriesKey(plan.id, step.id), occurrence: date, title: step.title,
    minutes: step.recurrence!.minutes, chapterId: phase.id, order: order++,
  }));
  return [...items, ...runs];
}

/**
 * Where a checkpoint stands in the plan, for the hint on the goal page: the next day it (or anything under it)
 * has an unchecked item, else today if it was worked on today.
 */
export function stepInPlan(plan: PlanResponse, step: PlanStep, tasks: ScheduledTask[], today: string) {
  const ids = new Set([...walk([step])].map((w) => w.step.id));
  const mine = tasks.filter((t) => t.planId === plan.id && ids.has(t.stepId) && !t.skipped);
  const next = mine.filter((t) => !t.done && t.date >= today).map((t) => t.date).sort()[0];
  if (next) return { date: next, done: false };
  return mine.some((t) => t.done && t.date === today) ? { date: today, done: true } : undefined;
}

// ---------------------------------------------------------------------------
// Streak

/** Consecutive days with at least one item done, ending today (or yesterday if nothing is done yet today). */
export function streak(tasks: ScheduledTask[], today: string) {
  const days = new Set(tasks.filter((t) => t.done).map((t) => t.date));
  let d = days.has(today) ? today : addDays(today, -1), n = 0;
  while (days.has(d)) { n++; d = addDays(d, -1); }
  return n;
}

export const todayString = () => localDate(new Date());

// ---------------------------------------------------------------------------
// From AI output to the tree

export interface StepDraft { title: string; description?: string; estimatedDuration?: string; frequency?: string; times?: number }

/** Steps from AI wording. A step the AI gave a run count becomes a repeat. */
export function toSteps(drafts: StepDraft[], today: string, chapterDays = 14, newId: () => string = () => crypto.randomUUID()): PlanStep[] {
  return drafts.filter((d) => d.title?.trim()).map((d) => normalizeStep({
    id: newId(), title: d.title.trim(), description: d.description ?? "", estimatedDuration: d.estimatedDuration || "待估算",
    difficulty: "Easy", type: "Action", isBreakable: (effortMinutes(d.estimatedDuration) ?? Infinity) > LEAF_MINUTES,
    ...(d.frequency?.trim() ? { frequency: d.frequency.trim() } : {}),
    ...(typeof d.times === "number" && d.times > 0 ? { times: Math.min(1000, Math.round(d.times)) } : {}),
  } as PlanStep, today, chapterDays));
}

/**
 * A repeat is whatever the AI gave a run count (times > 1); its cadence comes from the wording, weekly if unclear.
 * The count is the AI's, never asked. Without a count, a recognised cadence repeats until the chapter's expected end.
 */
function normalizeStep(step: PlanStep, today: string, chapterDays: number): PlanStep {
  const children = step.children?.map((c) => normalizeStep(c, today, chapterDays));
  const base = children ? { ...step, children } : step;
  if (base.recurrence) return base;
  const minutes = minutesFromText(base.estimatedDuration);
  const parsed = base.frequency ? parseFrequency(base.frequency, minutes, today, addDays(today, Math.max(1, chapterDays) - 1)) : null;
  if (base.times && base.times > 1) {
    const rule = parsed ?? { every: "week" as const, timesPerPeriod: 1, minutes, start: today, until: "", source: base.frequency };
    const { until: _until, ...cadence } = rule;
    void _until;
    return { ...base, kind: "habit", recurrence: { ...cadence, count: base.times } };
  }
  if (base.times === 1) return base;
  return parsed ? { ...base, kind: "habit", recurrence: parsed } : base;
}

/**
 * A goal fresh from the AI: first chapter current, the rest locked, cadences parsed, pace inferred.
 * `typed` is what the user wrote; the AI's title often drops "每周三小时".
 */
export function prepareGoal(plan: PlanResponse, plans: PlanResponse[], today: string, typed = ""): PlanResponse {
  return {
    ...plan,
    pace: plan.pace ?? defaultPace({ ...plan, goal: `${typed} ${plan.goal}` }, plans),
    phases: plan.phases.map((p, i) => ({
      ...p,
      status: i === 0 ? "current" : "locked",
      ...(i === 0 ? { startedOn: today } : {}),
      steps: p.steps.map((s) => normalizeStep(s, today, p.estimatedDays ?? 14)),
    })),
  };
}

// ---------------------------------------------------------------------------
// Sub-goals made by the old "往下拆" become children of the step they broke down

/**
 * A sub-goal (`parentId` + `parentStepId`) is folded into its parent: its steps, chapter by chapter, become the
 * ordered children of that step, and its day items move to the parent goal. Deepest first; no-op when there are none.
 */
export function foldSubGoals(plans: PlanResponse[], tasks: ScheduledTask[]) {
  let ps = plans, ts = tasks, changed = false;
  for (let guard = 0; guard < 20; guard++) {
    const parentIds = new Set(ps.map((p) => p.parentId).filter(Boolean));
    const leaf = ps.find((p) => p.parentId && p.parentStepId && !parentIds.has(p.id) && ps.some((x) => x.id === p.parentId));
    if (!leaf) break;
    const parent = ps.find((p) => p.id === leaf.parentId)!;
    changed = true;
    const taken = new Set([...parent.phases.flatMap((ph) => [...walk(ph.steps)].map((w) => w.step.id))]);
    const rename = new Map<string, string>();
    const copy = (s: PlanStep): PlanStep => {
      const id = taken.has(s.id) ? `${leaf.id.slice(0, 8)}-${s.id}` : s.id;
      taken.add(id);
      rename.set(s.id, id);
      return { ...s, id, ...(s.children ? { children: s.children.map(copy) } : {}) };
    };
    const children = leaf.phases.flatMap((ph) => ph.steps).map(copy);
    const merged = mapTree(parent, leaf.parentStepId!, (s) => ({ ...s, children: [...(s.children ?? []), ...children] }));
    const chapterId = findPath(merged, leaf.parentStepId!)?.phase.id;
    ps = ps.filter((p) => p.id !== leaf.id).map((p) => (p.id === parent.id ? merged : p));
    // An unchecked item for the whole step is replaced by the step's pieces.
    ts = ts.filter((t) => !(t.planId === parent.id && t.stepId === leaf.parentStepId && !t.done && !t.startedAt));
    ts = ts.map((t) => t.planId !== leaf.id ? t : {
      ...t, planId: parent.id, stepId: rename.get(t.stepId) ?? t.stepId, chapterId,
      ...(t.seriesId ? { seriesId: seriesKey(parent.id, rename.get(t.stepId) ?? t.stepId) } : {}),
    });
  }
  // A sub-goal whose parent is gone becomes a goal of its own.
  if (ps.some((p) => p.parentId && !ps.some((x) => x.id === p.parentId))) {
    changed = true;
    ps = ps.map((p) => (p.parentId && !ps.some((x) => x.id === p.parentId) ? { ...p, parentId: undefined, parentStepId: undefined } : p));
  }
  return { plans: ps, tasks: ts, changed };
}
