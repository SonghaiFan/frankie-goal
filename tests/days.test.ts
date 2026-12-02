import { test } from "node:test";
import assert from "node:assert/strict";
import type { PlanPhase, PlanResponse, PlanStep } from "../src/features/goals/types";
import type { ScheduledTask } from "../src/lib/goal-data";
import {
  assembleDay,
  carryOver,
  chapterCleared,
  chapterProgress,
  checkpointCompletion,
  dayItems,
  dayPlanned,
  foldSubGoals,
  isCleared,
  nextLeaves,
  habitsDue,
  needsPlanning,
  streak,
  toSteps,
  activeRepeats,
  stepInPlan,
} from "../src/lib/days.ts";

const step = (id: string, extra: Partial<PlanStep> = {}): PlanStep =>
  ({ id, title: id, description: "", estimatedDuration: "", difficulty: "Easy", type: "Action", isBreakable: false, ...extra }) as PlanStep;
const chapter = (id: string, steps: PlanStep[], extra: Partial<PlanPhase> = {}): PlanPhase =>
  ({ id, title: id, description: "", duration: "", steps, ...extra });
const goal = (phases: PlanPhase[], extra: Partial<PlanResponse> = {}): PlanResponse =>
  ({ id: "g", goal: "半马", summary: "", motivationalQuote: "", createdAt: 1, phases, pace: { dailyMinutes: 60, weekdays: [0, 1, 2, 3, 4, 5, 6] }, ...extra });
const item = (id: string, date: string, extra: Partial<ScheduledTask> = {}): ScheduledTask =>
  ({ id, planId: "g", stepId: "a", date, done: false, kind: "session", minutes: 20, ...extra });
let n = 0;
const ids = () => `n${++n}`;

test("unfinished items carry to today, a missed habit run is skipped instead", () => {
  const tasks = [
    item("old", "2026-11-29"),
    item("older", "2026-11-30", { carriedFrom: "2026-11-27" }),
    item("run", "2026-11-30", { kind: "occurrence", seriesId: "g:h", occurrence: "2026-11-30" }),
    item("done", "2026-11-30", { done: true }),
  ];
  const r = carryOver(tasks, "2026-12-01");
  const at = Object.fromEntries(r.tasks.map((t) => [t.id, t]));
  assert.deepEqual([at.old.date, at.old.carriedFrom], ["2026-12-01", "2026-11-29"]);
  assert.equal(at.older.carriedFrom, "2026-11-27", "keeps the first planned day");
  assert.equal(at.run.skipped, true);
  assert.equal(at.done.date, "2026-11-30");
  // Leftovers come first, stale ones (3+ days) last.
  const day = dayItems([...r.tasks, item("new", "2026-12-01", { order: 0 })], "2026-12-01").map((t) => t.id);
  assert.deepEqual(day, ["old", "new", "older"]);
});

test("planning is splitting: the day takes the next leaves in order, a big step blocks until split", () => {
  const h = (m: number) => `${m} 分钟`;
  const big = step("big", { estimatedDuration: "3 小时" });
  const g = goal([chapter("c1", [
    step("done", { doneOn: "2026-11-30", estimatedDuration: h(30) }),
    step("a", { estimatedDuration: h(20) }),
    big,
    step("rep", { kind: "habit", recurrence: { every: "day", minutes: 15, start: "2026-12-01", count: 2 } }),
  ], { status: "current" })]);
  const first = nextLeaves(g, [], 60);
  assert.deepEqual(first.leaves.map((s) => s.id), ["a"]);
  assert.equal(first.blocked?.id, "big", "3 hours must be split before it can go on a list");
  // After splitting, the pieces are leaves (≤ 1 hour), taken in order until the budget is full.
  const split = goal([chapter("c1", [
    g.phases[0].steps[0], g.phases[0].steps[1],
    { ...big, children: [step("b1", { estimatedDuration: h(30) }), step("b2", { estimatedDuration: h(40) }), step("b3", { estimatedDuration: h(30) })] },
    g.phases[0].steps[3],
  ], { status: "current" })]);
  const next = nextLeaves(split, [], 60);
  assert.deepEqual(next.leaves.map((s) => s.id), ["a", "b1", "b2"]);
  assert.equal(next.blocked, undefined);
  // Leaves already on a list are not taken twice.
  assert.deepEqual(nextLeaves(split, [item("x", "2026-12-01", { stepId: "a" })], 60).leaves.map((s) => s.id), ["b1", "b2"]);
  // The day: leaves first (each clears its own leaf), then the repeat runs.
  const day = assembleDay(split, [], "2026-12-01", next.leaves, ids);
  assert.deepEqual(day.map((t) => [t.stepId, t.order, t.completesStep ?? false]), [["a", 0, true], ["b1", 1, true], ["b2", 2, true], ["rep", 3, false]]);
  // Without AI a big step goes on the list as it is.
  assert.deepEqual(nextLeaves(g, [], 600, { unsplitAsLeaf: true }).leaves.map((s) => s.id), ["a", "big"]);
});

test("a split step is cleared when all its pieces are", () => {
  const parent = step("p", { children: [step("c1", { doneOn: "2026-12-01" }), step("c2")] });
  assert.equal(isCleared(parent), false);
  assert.equal(isCleared({ ...parent, children: [parent.children![0], { ...parent.children![1], doneOn: "2026-12-01" }] }), true);
  const g = goal([chapter("c1", [parent], { status: "current" })]);
  assert.equal(chapterCleared(g.phases[0]), false);
});

test("old sub-goals fold into the step they broke down, with their day items", () => {
  const root = goal([chapter("c1", [step("s"), step("t")], { status: "current" })], { id: "root" });
  const sub: PlanResponse = { ...goal([chapter("x1", [step("s"), step("k")]), chapter("x2", [step("m")])]), id: "sub", parentId: "root", parentStepId: "s" };
  const r = foldSubGoals([root, sub], [item("i", "2026-12-01", { planId: "sub", stepId: "k" }), item("whole", "2026-12-01", { planId: "root", stepId: "s" })]);
  assert.deepEqual(r.tasks.map((t) => t.id), ["i"], "the item for the whole step gives way to its pieces");
  assert.equal(r.changed, true);
  assert.deepEqual(r.plans.map((p) => p.id), ["root"]);
  const kids = r.plans[0].phases[0].steps[0].children!;
  assert.equal(kids.length, 3, "both chapters, in order");
  assert.notEqual(kids[0].id, "s", "a clashing id is renamed");
  assert.deepEqual([r.tasks[0].planId, r.tasks[0].stepId], ["root", "k"]);
  assert.equal(foldSubGoals(r.plans, r.tasks).changed, false);
});

test("habits must be done in full: a skipped run is made up after the rule ends", () => {
  const rule = { every: "day" as const, minutes: 15, start: "2026-12-01", count: 2 };
  const g = goal([chapter("c1", [step("h", { kind: "habit", recurrence: rule })], { status: "current" })]);
  const run = (date: string, extra: Partial<ScheduledTask>) => item(date, date, { kind: "occurrence", seriesId: "g:h", occurrence: date, stepId: "h", ...extra });
  const tasks = [run("2026-12-01", { done: true }), run("2026-12-02", { skipped: true })];
  assert.equal(habitsDue(g, "2026-12-03", tasks).length, 1, "make-up");
  assert.equal(habitsDue(g, "2026-12-03", [...tasks, run("2026-12-03", { done: true })]).length, 0, "already there");
  assert.equal(habitsDue(g, "2026-12-04", [run("2026-12-01", { done: true }), run("2026-12-02", { done: true })]).length, 0, "done in full");
  const locked = goal([chapter("c1", [step("h", { kind: "habit", recurrence: rule })], { status: "locked" })]);
  assert.equal(habitsDue(locked, "2026-12-01", []).length, 0);
});

test("planning state and chapter progress", () => {
  const g = goal([chapter("c1", [step("a"), step("b", { doneOn: "2026-11-30" })], { status: "current", estimatedDays: 7 }), chapter("c2", [], { status: "locked" })], { scheduledOn: "2026-12-01" });
  assert.equal(needsPlanning(g, [], "2026-12-01"), true);
  assert.equal(needsPlanning({ ...g, scheduledOn: undefined }, [], "2026-12-01"), false, "an overview is not in the plan");
  assert.equal(dayPlanned({ ...g, plannedThrough: "2026-12-02" }, [], "2026-12-01"), true);
  assert.equal(dayPlanned(g, [item("c", "2026-12-01", { carriedFrom: "2026-11-30" })], "2026-12-01"), false, "leftovers alone don't settle a day");
  assert.equal(chapterCleared(g.phases[0]), false);
  const p = chapterProgress(g, g.phases[0], [item("x", "2026-11-30", { done: true, chapterId: "c1" }), item("y", "2026-11-30", { done: true, chapterId: "c1" })]);
  assert.deepEqual([p.cleared, p.total, p.days, p.estimatedDays], [1, 2, 1, 7]);
});

test("streak counts back from today, or from yesterday before anything is done today", () => {
  const done = (d: string) => item(d, d, { done: true });
  const tasks = [done("2026-11-28"), done("2026-11-29"), done("2026-11-30")];
  assert.equal(streak(tasks, "2026-12-01"), 3);
  assert.equal(streak([...tasks, done("2026-12-01")], "2026-12-01"), 4);
  assert.equal(streak(tasks, "2026-12-02"), 0);
});

test("the AI decides how many times a repeat runs; one-offs stay checkpoints", () => {
  const [once, weekly, vague] = toSteps([
    { title: "买泳镜", frequency: "", times: 0, estimatedDuration: "30分钟" },
    { title: "模拟面试", frequency: "每周一次", times: 5, estimatedDuration: "1 小时" },
    { title: "复盘错题", frequency: "看情况", times: 4 },
  ], "2026-12-01", 14, ids);
  assert.equal(once.kind, undefined);
  assert.deepEqual([weekly.kind, weekly.recurrence?.count, weekly.recurrence?.timesPerPeriod, weekly.recurrence?.until], ["habit", 5, 1, undefined]);
  assert.equal(vague.recurrence?.count, 4, "unclear cadence falls back to weekly, the count still holds");
  const g = goal([chapter("c1", [once, weekly], { status: "current" })], { scheduledOn: "2026-12-01" });
  const [r] = activeRepeats(g, [], "2026-12-02");
  assert.deepEqual([r.step.title, r.done, r.target], ["模拟面试", 0, 5]);
  assert.ok(r.next, "knows when it comes up next");
});

test("a checkpoint knows when it next comes up in the plan", () => {
  const g = goal([chapter("c1", [step("a"), step("b")], { status: "current" })]);
  const tasks = [item("x", "2026-12-03"), item("y", "2026-12-02"), item("z", "2026-12-01", { done: true, stepId: "b" })];
  assert.deepEqual(stepInPlan(g, g.phases[0].steps[0], tasks, "2026-12-01"), { date: "2026-12-02", done: false });
  assert.deepEqual(stepInPlan(g, g.phases[0].steps[1], tasks, "2026-12-01"), { date: "2026-12-01", done: true });
  assert.equal(stepInPlan(g, g.phases[0].steps[1], tasks, "2026-12-02"), undefined, "not planned any more");
});


test("unchecking a completed child reopens its chapter and preserves sibling progress", () => {
  const today = "2026-12-02";
  const plan = goal([chapter("intro", [step("parent", { children: [step("a"), step("b")] })])]);
  const tasks = ["a", "b"].map(id => item(id, today, { stepId: id, completesStep: true }));
  const checked = checkpointCompletion([plan], tasks, "g", "parent", true, today);
  assert.deepEqual(checked.tasks.map(t => t.done), [true, true]);
  const undo = checkpointCompletion(checked.plans, checked.tasks, "g", "a", false, today);
  assert.deepEqual(undo.tasks.map(t => t.done), [false, true]);
  assert.equal(chapterProgress(undo.plans[0], undo.plans[0].phases[0], undo.tasks).cleared, 0);
  const derived = goal([chapter("intro", [step("parent", { children: [step("a", {doneOn: today})] })])]);
  const reopened = checkpointCompletion([derived], checked.tasks, "g", "parent", false, today);
  assert.equal(chapterCleared(reopened.plans[0].phases[0]), false);
});
