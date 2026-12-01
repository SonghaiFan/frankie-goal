/**
 * Deterministic scheduling. AI proposes content and rules; this file decides dates.
 * See docs/planning-model.md §4–§6.
 *
 *  - stepKind / parseFrequency / describeRule: what a leaf is and how it repeats
 *  - ruleDates / seriesOccurrences / habitProgress: habits, which must be done in full
 *  - reconcile: daily pass — expire missed habit runs (append make-ups), slip overdue sessions,
 *    ripple only what is blocked by dependency or pushed out of capacity, flag milestone conflicts
 */
import type { PlanPhase, PlanResponse, PlanStep, Recurrence, WorkKind } from "../features/goals/types";
import type { ScheduledTask } from "./goal-data";
import { localDate, parseLocalDate } from "./goal-data.ts";

const DAY = 86400000;
export const addDays = (date: string, n: number) => {
  const d = parseLocalDate(date);
  d.setDate(d.getDate() + n);
  return localDate(d);
};
const daysBetween = (a: string, b: string) => Math.round((parseLocalDate(b).getTime() - parseLocalDate(a).getTime()) / DAY);
const weekday = (date: string) => parseLocalDate(date).getDay();
const mondayOf = (date: string) => addDays(date, -((weekday(date) + 6) % 7));
const maxDate = (a: string, b: string) => (a > b ? a : b);

/** "30分钟" / "1.5 小时" → minutes; 30 when unknown. */
export function minutesFromText(text: string) {
  const h = text.match(/(\d+(?:\.\d+)?)\s*(?:小时|hours?|hrs?|h\b)/i), m = text.match(/(\d+(?:\.\d+)?)\s*(?:分钟|分|minutes?|mins?|m\b)/i);
  return Math.ceil(Number(h?.[1] || 0) * 60 + Number(m?.[1] || 0)) || 30;
}

export function stepKind(step: PlanStep, phase?: PlanPhase): WorkKind {
  if (step.kind) return step.kind;
  if (step.milestoneDate) return "milestone";
  return phase?.isRecurring ? "habit" : "once";
}

export function findStep(plans: PlanResponse[], planId: string, stepId: string) {
  const plan = plans.find((p) => p.id === planId);
  for (const phase of plan?.phases ?? []) {
    const step = phase.steps.find((s) => s.id === stepId);
    if (step) return { plan: plan!, phase, step, kind: stepKind(step, phase) };
  }
  return undefined;
}

export const taskKind = (t: ScheduledTask) => t.kind ?? "session";
export const seriesKey = (planId: string, stepId: string) => `${planId}:${stepId}`;

// ---------------------------------------------------------------------------
// Rules

const CN_NUM: Record<string, number> = { 一: 1, 两: 2, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7 };
const CN_DAY: Record<string, number> = { 日: 0, 天: 0, 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6 };
const EN_DAY = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];

/** Best-effort parse of AI/user wording. Returns null when unsure — then the user picks. */
export function parseFrequency(text: string, minutes: number, start: string, until: string): Recurrence | null {
  const t = text.trim();
  if (!t) return null;
  const base = { minutes, start, until, source: t };
  if (/隔天|隔日|every other day/i.test(t)) return { ...base, every: "day", interval: 2 };
  if (/每天|每日|天天|daily|every ?day/i.test(t)) return { ...base, every: "day" };
  const fixed = t.match(/每周([一二三四五六日天、,，和与及]+)(?!次)/);
  if (fixed) {
    const days = [...new Set([...fixed[1]].filter((c) => c in CN_DAY).map((c) => CN_DAY[c]))];
    if (days.length) return { ...base, every: "week", weekdays: days.sort() };
  }
  const en = [...t.toLowerCase().matchAll(/\b(sun|mon|tue|wed|thu|fri|sat)[a-z]*\b/g)].map((m) => EN_DAY.indexOf(m[1]));
  if (en.length && /every|each|on/i.test(t)) return { ...base, every: "week", weekdays: [...new Set(en)].sort() };
  const times = t.match(/(?:每周|一周|每星期)\s*([1-7一两二三四五六七])\s*次/) || t.match(/([1-7])\s*(?:x|times?)\s*(?:a|per|\/)\s*week/i);
  if (times) {
    const n = /\d/.test(times[1]) ? Number(times[1]) : CN_NUM[times[1]];
    if (n) return { ...base, every: "week", timesPerPeriod: n };
  }
  if (/每周|每星期|weekly|every ?week/i.test(t)) return { ...base, every: "week", timesPerPeriod: 1 };
  return null;
}

const WEEK_CN = ["日", "一", "二", "三", "四", "五", "六"];
export function describeRule(r: Recurrence) {
  const every =
    r.every === "day"
      ? r.interval && r.interval > 1 ? `每 ${r.interval} 天` : "每天"
      : r.weekdays?.length
        ? `每周${r.weekdays.map((d) => WEEK_CN[d]).join("")}`
        : `${r.interval && r.interval > 1 ? `每 ${r.interval} 周` : "每周"} ${r.timesPerPeriod ?? 1} 次`;
  const end = r.count ? `共 ${r.count} 次` : r.until ? `至 ${r.until.slice(5).replace("-", "/")}` : "";
  return [every, `${r.minutes}′`, end].filter(Boolean).join(" · ");
}

interface PlaceOptions {
  /** Weekdays the user is available on. */
  allowed?: number[];
  /** Minutes already taken per day. */
  occupied?: Record<string, number>;
  dailyMinutes?: number;
}

/** All dates of a rule, from start to until / count (capped at ~3 years). Deterministic. */
export function ruleDates(r: Recurrence, opts: PlaceOptions = {}): string[] {
  const out: string[] = [];
  const stopDate = r.until ?? addDays(r.start, 3 * 366);
  const limit = r.count ?? 2000;
  const interval = r.interval ?? 1;
  const allowed = opts.allowed?.length ? opts.allowed : [0, 1, 2, 3, 4, 5, 6];
  const load = (d: string) => opts.occupied?.[d] ?? 0;
  const fits = (d: string) => opts.dailyMinutes === undefined || load(d) + r.minutes <= opts.dailyMinutes;

  if (r.every === "day") {
    for (let d = r.start; d <= stopDate && out.length < limit; d = addDays(d, interval)) out.push(d);
    return out;
  }
  const firstMonday = mondayOf(r.start);
  for (let w = 0, monday = firstMonday; monday <= stopDate && out.length < limit; w++, monday = addDays(monday, 7)) {
    if (w % interval) continue;
    const week = [0, 1, 2, 3, 4, 5, 6].map((i) => addDays(monday, i)).filter((d) => d >= r.start && d <= stopDate);
    if (r.weekdays?.length) {
      for (const d of week) if (r.weekdays.includes(weekday(d)) && out.length < limit) out.push(d);
      continue;
    }
    // N times a week, no fixed days: spread across the week, prefer available and lightly loaded days.
    const n = r.timesPerPeriod ?? 1;
    const candidates = week.filter((d) => allowed.includes(weekday(d)));
    const open = candidates.filter(fits);
    // Prefer days with room; spread the picks evenly over the part of the week that is left.
    const pool = open.length >= Math.min(n, candidates.length) ? open : candidates.length ? candidates : week;
    const first = daysBetween(monday, week[0]);
    const span = daysBetween(week[0], week[week.length - 1]) + 1;
    const chosen: string[] = [];
    for (let i = 0; i < n && chosen.length < pool.length; i++) {
      const ideal = first + Math.floor((i * span) / n);
      const ranked = pool
        .filter((d) => !chosen.includes(d))
        .sort((a, b) =>
          Math.abs(daysBetween(monday, a) - ideal) - Math.abs(daysBetween(monday, b) - ideal) ||
          load(a) - load(b) ||
          a.localeCompare(b));
      chosen.push(ranked[0]);
    }
    for (const d of chosen.sort()) if (out.length < limit) out.push(d);
  }
  return out;
}

/** How many times the habit must be done in full. */
export const targetCount = (r: Recurrence) => r.count ?? ruleDates(r).length;

/** The next rule date strictly after `after` (for make-ups). */
export function nextRuleDate(r: Recurrence, after: string, opts: PlaceOptions = {}) {
  const start = addDays(after, 1);
  if (r.every === "day") {
    const interval = r.interval ?? 1;
    const offset = daysBetween(r.start, start);
    const k = Math.max(0, Math.ceil(offset / interval));
    return maxDate(start, addDays(r.start, k * interval));
  }
  return ruleDates({ ...r, start, until: undefined, count: 1 }, opts)[0] ?? start;
}

export function habitProgress(r: Recurrence, tasks: ScheduledTask[], series: string) {
  const runs = tasks.filter((t) => t.seriesId === series);
  const done = runs.filter((t) => t.done).length;
  return { done, skipped: runs.filter((t) => t.skipped).length, target: targetCount(r), pending: runs.filter((t) => !t.done && !t.skipped).length };
}

/** Occurrence tasks for a habit step, from today on, keeping any existing done/skipped history. */
export function seriesOccurrences(
  plan: PlanResponse,
  step: PlanStep,
  rule: Recurrence,
  tasks: ScheduledTask[],
  today: string,
  opts: PlaceOptions = {},
  newId: () => string = () => crypto.randomUUID(),
): ScheduledTask[] {
  const series = seriesKey(plan.id, step.id);
  const history = tasks.filter((t) => t.seriesId === series && (t.done || t.skipped || t.startedAt));
  const done = history.filter((t) => t.done).length;
  const need = Math.max(0, targetCount(rule) - done);
  const taken = new Set(history.map((t) => t.occurrence));
  const from = maxDate(rule.start, today);
  // Expand far enough to cover make-ups beyond `until`.
  const dates: string[] = [];
  const base = ruleDates({ ...rule, start: from, count: undefined, until: rule.until }, opts).filter((d) => !taken.has(d));
  dates.push(...base.slice(0, need));
  let last = dates.at(-1) ?? history.map((t) => t.occurrence ?? t.date).sort().at(-1) ?? addDays(from, -1);
  while (dates.length < need) {
    last = nextRuleDate(rule, last, opts);
    if (!taken.has(last)) dates.push(last);
  }
  const fresh = dates.map<ScheduledTask>((d) => ({
    id: newId(), planId: plan.id, stepId: step.id, date: d, occurrence: d, seriesId: series,
    kind: "occurrence", title: step.title, description: step.description, minutes: rule.minutes, done: false,
  }));
  return [...history, ...fresh];
}

// ---------------------------------------------------------------------------
// Daily reconcile

export interface Move { id: string; from: string; to: string; cause: "overdue" | "ripple" }
export interface Conflict { milestoneId: string; taskId: string; milestoneDate: string; taskDate: string }
export interface ReconcileResult {
  tasks: ScheduledTask[];
  skipped: string[];
  madeUp: string[];
  moves: Move[];
  conflicts: Conflict[];
}

function capacityOf(plans: PlanResponse[], planId: string) {
  const p = plans.find((x) => x.id === planId)?.planning;
  return { daily: p?.dailyMinutes ?? Infinity, weekdays: p?.weekdays?.length ? p.weekdays : [0, 1, 2, 3, 4, 5, 6] };
}

const minutesOf = (t: ScheduledTask, plans: PlanResponse[]) => {
  if (t.minutes !== undefined) return t.minutes;
  const d = findStep(plans, t.planId, t.stepId)?.step.estimatedDuration ?? "";
  const h = d.match(/(\d+(?:\.\d+)?)\s*(?:小时|hours?|hrs?|h\b)/i), m = d.match(/(\d+(?:\.\d+)?)\s*(?:分钟|分|minutes?|mins?|m\b)/i);
  return Math.ceil(Number(h?.[1] || 0) * 60 + Number(m?.[1] || 0)) || 30;
};

/** Habits: past unfinished runs become skipped, and the series is topped up at its end. */
function expireHabits(tasks: ScheduledTask[], plans: PlanResponse[], today: string, newId: () => string) {
  const skipped: string[] = [], madeUp: string[] = [];
  let out = tasks.map((t) => {
    if (taskKind(t) === "occurrence" && !t.done && !t.skipped && t.date < today) {
      skipped.push(t.id);
      return { ...t, skipped: true };
    }
    return t;
  });
  for (const series of new Set(out.filter((t) => t.seriesId).map((t) => t.seriesId!))) {
    const sample = out.find((t) => t.seriesId === series)!;
    const found = findStep(plans, sample.planId, sample.stepId);
    const rule = found?.step.recurrence;
    if (!rule) continue;
    const runs = out.filter((t) => t.seriesId === series);
    const need = Math.max(0, targetCount(rule) - runs.filter((t) => t.done).length);
    const pending = runs.filter((t) => !t.done && !t.skipped);
    let last = runs.map((t) => t.occurrence ?? t.date).sort().at(-1) ?? today;
    const taken = new Set(runs.map((t) => t.occurrence));
    for (let i = pending.length; i < need; i++) {
      do last = nextRuleDate(rule, maxDate(last, addDays(today, -1)), { allowed: capacityOf(plans, sample.planId).weekdays });
      while (taken.has(last));
      taken.add(last);
      const t: ScheduledTask = { ...sample, id: newId(), date: last, occurrence: last, done: false, skipped: undefined, startedAt: undefined, pinned: undefined, originalDate: undefined };
      madeUp.push(t.id);
      out = [...out, t];
    }
  }
  return { tasks: out, skipped, madeUp };
}

/**
 * Slip overdue sessions to today and ripple forward only what must move:
 * dependents and later sessions of the same source that would now be out of order,
 * and tasks pushed out of a day whose capacity was taken by something that moved in.
 * Done, skipped, pinned, habit runs and milestones never move.
 */
export function ripple(tasks: ScheduledTask[], plans: PlanResponse[], today: string) {
  const movable = (t: ScheduledTask) => !t.done && !t.skipped && !t.pinned && taskKind(t) === "session";
  const occupied: Record<string, number> = {};
  for (const t of tasks) if (!movable(t) && !t.skipped) occupied[t.date] = (occupied[t.date] ?? 0) + minutesOf(t, plans);
  const placed = new Map<string, string>();
  const disturbed = new Set<string>();
  const lastOfSource = new Map<string, string>();
  const moves: Move[] = [];
  const order = tasks.map((t, i) => [t, i] as const).filter(([t]) => movable(t))
    .sort(([a, i], [b, j]) => a.date.localeCompare(b.date) || i - j);
  for (const [t] of order) {
    let earliest = maxDate(t.date, today);
    for (const id of t.dependsOn ?? []) {
      const dep = tasks.find((x) => x.id === id);
      if (dep && !dep.done) earliest = maxDate(earliest, placed.get(dep.id) ?? dep.date);
    }
    const source = t.sourceKey ?? `${t.planId}:${t.stepId}`;
    if (lastOfSource.has(source)) earliest = maxDate(earliest, lastOfSource.get(source)!);
    const { daily, weekdays } = capacityOf(plans, t.planId);
    const minutes = minutesOf(t, plans);
    const fits = (d: string) => (occupied[d] ?? 0) + minutes <= daily;
    let date = earliest;
    const mustCheck = earliest !== t.date || disturbed.has(t.date);
    if (mustCheck) {
      for (let i = 0; i < 400 && (!weekdays.includes(weekday(date)) || !fits(date)); i++) date = addDays(date, 1);
    }
    placed.set(t.id, date);
    lastOfSource.set(source, date);
    occupied[date] = (occupied[date] ?? 0) + minutes;
    if (date !== t.date) {
      disturbed.add(date);
      moves.push({ id: t.id, from: t.date, to: date, cause: t.date < today ? "overdue" : "ripple" });
    }
  }
  const next = tasks.map((t) => {
    const d = placed.get(t.id);
    return d && d !== t.date ? { ...t, date: d, originalDate: t.originalDate ?? t.date } : t;
  });
  return { tasks: next, moves, conflicts: milestoneConflicts(next, plans) };
}

/** Everything listed before a milestone in its goal must happen on or before the milestone date. */
export function milestoneConflicts(tasks: ScheduledTask[], plans: PlanResponse[]): Conflict[] {
  const out: Conflict[] = [];
  for (const m of tasks.filter((t) => taskKind(t) === "milestone" && !t.done)) {
    const steps = plans.find((p) => p.id === m.planId)?.phases.flatMap((p) => p.steps.map((s) => s.id)) ?? [];
    const k = steps.indexOf(m.stepId);
    for (const t of tasks)
      if (t.planId === m.planId && taskKind(t) === "session" && !t.done && steps.indexOf(t.stepId) < k && t.date > m.date)
        out.push({ milestoneId: m.id, taskId: t.id, milestoneDate: m.date, taskDate: t.date });
  }
  return out;
}

export function reconcile(tasks: ScheduledTask[], plans: PlanResponse[], today: string, newId: () => string = () => crypto.randomUUID()): ReconcileResult {
  const habits = expireHabits(tasks, plans, today, newId);
  const r = ripple(habits.tasks, plans, today);
  return { tasks: r.tasks, skipped: habits.skipped, madeUp: habits.madeUp, moves: r.moves, conflicts: r.conflicts };
}

/** Move one task to a date the user chose: pin it, then ripple its dependents. */
export function moveTask(tasks: ScheduledTask[], plans: PlanResponse[], id: string, date: string, today: string) {
  parseLocalDate(date);
  const moved = tasks.map((t) => (t.id === id ? { ...t, date, pinned: true, originalDate: undefined } : t));
  return ripple(moved, plans, today);
}
