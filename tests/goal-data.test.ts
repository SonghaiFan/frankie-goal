import { test } from "node:test";
import assert from "node:assert/strict";
import { BACKUP_VERSION, localDate, parseBackup, parseLocalDate, validatePlan } from "../src/lib/goal-data.ts";

const goal = {
  id: "g", goal: "目标", summary: "", motivationalQuote: "", createdAt: 1,
  phases: [
    { id: "c1", title: "第一章", description: "", duration: "", outcome: "能跑 3 公里", estimatedDays: 7,
      steps: [{ id: "s", title: "关卡", description: "", estimatedDuration: "1 小时", difficulty: "Easy", type: "Action", isBreakable: true }] },
    { id: "c2", title: "第二章", description: "", duration: "", steps: [] },
  ],
};
const task = { id: "t", planId: "g", stepId: "s", date: "2026-10-28", done: false };
const backup = (extra: Record<string, unknown> = {}) => ({ version: BACKUP_VERSION, plans: [goal], tasks: [task], ...extra });

test("a goal fresh from the AI gets its path: first chapter current, the rest locked", () => {
  const plan = validatePlan(goal);
  assert.deepEqual(plan.phases.map((p) => p.status), ["current", "locked"]);
  assert.equal(plan.phases[0].outcome, "能跑 3 公里");
});

test("a backup roundtrips plans and day lists", () => {
  const first = parseBackup(backup({ tasks: [{ ...task, done: true, order: 0, carriedFrom: "2026-10-27", completesStep: true }] }));
  const again = parseBackup(JSON.parse(JSON.stringify({ version: BACKUP_VERSION, ...first })));
  assert.equal(again.tasks[0].done, true);
  assert.equal(again.tasks[0].carriedFrom, "2026-10-27");
  assert.equal(again.plans[0].id, "g");
});

test("only the current backup version is read", () => {
  assert.throws(() => parseBackup({ version: 1, data: null, plans: [goal], tasks: [] }), /当前版本/);
  assert.throws(() => parseBackup(goal), /当前版本/);
  assert.throws(() => parseBackup([goal]));
});

test("dates are local calendar days", () => {
  assert.throws(() => parseLocalDate("2026-02-30"));
  assert.equal(localDate(parseLocalDate("2026-10-28")), "2026-10-28");
});

test("invalid imports reject before modifying state", () => {
  const bad = { ...goal, phases: [{ ...goal.phases[0], steps: [{ ...goal.phases[0].steps[0], difficulty: "Unknown" }] }] };
  assert.throws(() => parseBackup(backup({ plans: [bad], tasks: [] })));
  assert.throws(() => parseBackup(backup({ tasks: [{ ...task, planId: "missing" }] })));
  assert.throws(() => parseBackup(backup({ tasks: [{ ...task, kind: "milestone" }] })));
});

test("duplicate goal IDs, task IDs and repeat runs reject; a checkpoint may recur across days", () => {
  assert.throws(() => parseBackup(backup({ plans: [goal, goal], tasks: [] })));
  assert.throws(() => parseBackup(backup({ tasks: [task, { ...task, date: "2026-10-29" }] })));
  const run = { ...task, kind: "occurrence", seriesId: "g:s", occurrence: "2026-10-28" };
  assert.throws(() => parseBackup(backup({ tasks: [run, { ...run, id: "t2" }] })));
  const days = parseBackup(backup({ tasks: [task, { ...task, id: "t2", date: "2026-10-29", order: 0 }] }));
  assert.equal(days.tasks.length, 2);
});
