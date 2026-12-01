import { test } from "node:test";
import assert from "node:assert/strict";
import type { PlanResponse } from "../src/features/goals/types";
import type { ScheduledTask } from "../src/lib/goal-data";
import {
  describeRule,
  habitProgress,
  milestoneConflicts,
  moveTask,
  parseFrequency,
  reconcile,
  ripple,
  ruleDates,
  seriesOccurrences,
  targetCount,
} from "../src/lib/scheduler.ts";

const step = (id: string, extra = {}) => ({ id, title: id, description: "", estimatedDuration: "30分钟", difficulty: "Easy", type: "Action", isBreakable: false, ...extra });
const plan = (steps: ReturnType<typeof step>[], planning?: Partial<NonNullable<PlanResponse["planning"]>>): PlanResponse => ({
  id: "g", goal: "半马", summary: "", motivationalQuote: "", createdAt: 1,
  phases: [{ id: "p", title: "", description: "", duration: "", isRecurring: false, steps: steps as PlanResponse["phases"][0]["steps"] }],
  ...(planning ? { planning: { startDate: "2026-12-01", endDate: "2026-12-31", dailyMinutes: 60, weekdays: [0, 1, 2, 3, 4, 5, 6], ...planning } } : {}),
});
const session = (id: string, date: string, extra: Partial<ScheduledTask> = {}): ScheduledTask => ({ id, planId: "g", stepId: id[0], date, done: false, minutes: 30, kind: "session", ...extra });
let n = 0;
const ids = () => `new${++n}`;

test("frequency wording becomes a structured rule, or null when unsure", () => {
  const p = (t: string) => parseFrequency(t, 30, "2026-12-01", "2026-12-31");
  assert.deepEqual(p("每天")?.every, "day");
  assert.equal(p("隔天")?.interval, 2);
  assert.deepEqual(p("每周一三五")?.weekdays, [1, 3, 5]);
  assert.equal(p("每周三次")?.timesPerPeriod, 3);
  assert.equal(p("3 times a week")?.timesPerPeriod, 3);
  assert.deepEqual(p("Every Monday")?.weekdays, [1]);
  assert.equal(p("看情况"), null);
  assert.equal(describeRule(p("每周三次")!), "每周 3 次 · 30′ · 至 12/31");
});

test("rule dates are deterministic, bounded and spread across the week", () => {
  const weekly = { every: "week" as const, timesPerPeriod: 3, minutes: 30, start: "2026-11-30", until: "2026-12-13" };
  const dates = ruleDates(weekly);
  assert.equal(dates.length, 6);
  assert.deepEqual(dates.slice(0, 3), ["2026-11-30", "2026-12-02", "2026-12-04"]); // Mon, Wed, Fri
  assert.deepEqual(ruleDates(weekly), dates);
  assert.equal(targetCount({ every: "day", minutes: 10, start: "2026-12-01", count: 5 }), 5);
  assert.deepEqual(ruleDates({ every: "week", weekdays: [2, 4], minutes: 30, start: "2026-12-01", count: 3 }), ["2026-12-01", "2026-12-03", "2026-12-08"]);
  // Busy days are avoided when a lighter day in the same week fits.
  const avoid = ruleDates({ ...weekly, until: "2026-12-06" }, { occupied: { "2026-11-30": 60 }, dailyMinutes: 60 });
  assert.ok(!avoid.includes("2026-11-30"));
});

test("a missed habit run is skipped, never piled up, and made up at the end so the total is done in full", () => {
  const rule = { every: "day" as const, minutes: 20, start: "2026-12-01", count: 3 };
  const g = plan([step("h", { kind: "habit", recurrence: rule })]);
  const runs = seriesOccurrences(g, g.phases[0].steps[0], rule, [], "2026-12-01", {}, ids);
  assert.deepEqual(runs.map((t) => t.date), ["2026-12-01", "2026-12-02", "2026-12-03"]);
  const r = reconcile(runs, [g], "2026-12-02", ids);
  assert.equal(r.skipped.length, 1);
  assert.equal(r.madeUp.length, 1);
  const pending = r.tasks.filter((t) => !t.done && !t.skipped).map((t) => t.date);
  assert.deepEqual(pending, ["2026-12-02", "2026-12-03", "2026-12-04"]);
  assert.equal(habitProgress(rule, r.tasks, "g:h").target, 3);
  // Running again the same day changes nothing.
  const again = reconcile(r.tasks, [g], "2026-12-02", ids);
  assert.equal(again.moves.length + again.skipped.length + again.madeUp.length, 0);
});

test("an overdue session slips to today and pulls its dependents, leaving independent work alone", () => {
  const g = plan([step("a"), step("b"), step("c")], { dailyMinutes: 60 });
  const tasks = [
    session("a1", "2026-12-01"),
    session("b1", "2026-12-02", { dependsOn: ["a1"] }),
    session("b2", "2026-12-02"),
    session("c1", "2026-12-05"),
  ];
  const r = ripple(tasks, [g], "2026-12-02");
  const at = Object.fromEntries(r.tasks.map((t) => [t.id, t.date]));
  assert.equal(at.a1, "2026-12-02");
  assert.equal(at.b1, "2026-12-02"); // same day allowed, capacity 60 = 30 + 30
  assert.equal(at.b2, "2026-12-03"); // pushed out of today's capacity
  assert.equal(at.c1, "2026-12-05"); // untouched
  assert.equal(r.tasks.find((t) => t.id === "a1")!.originalDate, "2026-12-01");
  assert.deepEqual(r.moves.map((m) => [m.id, m.cause]), [["a1", "overdue"], ["b2", "ripple"]]);
});

test("pinned tasks, habit runs and done work never move; milestones flag conflicts instead of moving", () => {
  const g = plan([step("a"), step("m", { kind: "milestone", milestoneDate: "2026-12-03" })], { dailyMinutes: 30 });
  const tasks: ScheduledTask[] = [
    session("a1", "2026-12-01"),
    session("a2", "2026-12-03"),
    { ...session("x", "2026-12-02"), pinned: true, stepId: "a" },
    { id: "m", planId: "g", stepId: "m", date: "2026-12-03", done: false, kind: "milestone", minutes: 0 },
  ];
  const r = ripple(tasks, [g], "2026-12-02");
  const at = Object.fromEntries(r.tasks.map((t) => [t.id, t.date]));
  assert.equal(at.x, "2026-12-02");
  assert.equal(at.m, "2026-12-03");
  assert.equal(at.a1, "2026-12-03"); // today is full (pinned x), so the next day
  assert.equal(at.a2, "2026-12-04"); // same source must follow a1, then capacity
  assert.deepEqual(milestoneConflicts(r.tasks, [g]).map((c) => c.taskId), ["a2"]);
});

test("dragging a task pins it and carries its dependents along", () => {
  const g = plan([step("a"), step("b")]);
  const tasks = [session("a1", "2026-12-02"), session("b1", "2026-12-03", { dependsOn: ["a1"] })];
  const r = moveTask(tasks, [g], "a1", "2026-12-06", "2026-12-01");
  const at = Object.fromEntries(r.tasks.map((t) => [t.id, t]));
  assert.equal(at.a1.pinned, true);
  assert.equal(at.b1.date, "2026-12-06");
});
