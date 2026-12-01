/**
 * Habit rules. AI proposes the wording; this file decides the dates.
 *  - stepKind / parseFrequency / describeRule: what a step is and how it repeats
 *  - ruleDates / targetCount / habitProgress: habits, which must be done in full
 * Days and chapters live in days.ts.
 */
import type { PlanResponse, PlanStep, Recurrence, WorkKind } from "../features/goals/types";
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

const CN_N: Record<string, number> = { 半: 0.5, 一: 1, 两: 2, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10 };
const UNIT_MIN: [RegExp, number][] = [
  [/^(?:分钟|分|minutes?|mins?|m)$/i, 1],
  [/^(?:个)?(?:小时|钟头|hours?|hrs?|h)$/i, 60],
  [/^(?:天|日|days?|d)$/i, 240], // a working day of focus
  [/^(?:周|星期|weeks?|w)$/i, 1200],
  [/^(?:个)?(?:月|months?)$/i, 4800],
];
/**
 * Focused effort in minutes from wording like "2 Hours", "1.5 小时", "3 Days", "半小时", "1-2 hours" (upper bound).
 * Undefined when there is no number with a known unit.
 */
export function effortMinutes(text: string | undefined): number | undefined {
  if (!text) return undefined;
  let total = 0, found = false;
  const re = /(\d+(?:\.\d+)?|[半一两二三四五六七八九十])\s*(个?(?:小时|钟头|月)|分钟|分|天|日|周|星期|[a-z]+)/gi;
  for (const m of text.matchAll(re)) {
    const unit = UNIT_MIN.find(([u]) => u.test(m[2]));
    if (!unit) continue;
    const n = /\d/.test(m[1]) ? Number(m[1]) : CN_N[m[1]];
    total += n * unit[1];
    found = true;
  }
  if (/半(?:个)?小时/.test(text) && !found) return 30;
  return found ? Math.round(total) : undefined;
}

/** One sitting: a step of an hour or less is not split further. */
export const MAX_SITTING = 60;
export function canBreakDown(step: PlanStep) {
  const m = effortMinutes(step.estimatedDuration);
  return stepKind(step) !== "habit" && (m === undefined || m > MAX_SITTING);
}

export function stepKind(step: PlanStep): WorkKind {
  return step.kind ?? (step.recurrence ? "habit" : "once");
}

export function findStep(plans: PlanResponse[], planId: string, stepId: string) {
  const plan = plans.find((p) => p.id === planId);
  const search = (steps: PlanStep[]): PlanStep | undefined => {
    for (const s of steps) {
      if (s.id === stepId) return s;
      const hit = s.children && search(s.children);
      if (hit) return hit;
    }
  };
  for (const phase of plan?.phases ?? []) {
    const step = search(phase.steps);
    if (step) return { plan: plan!, phase, step, kind: stepKind(step) };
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
