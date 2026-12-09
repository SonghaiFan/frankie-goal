import { test } from "node:test";
import assert from "node:assert/strict";
import { Difficulty, TaskType, type PlanResponse } from "../src/features/goals/types.ts";
import type { ScheduledTask } from "../src/lib/goal-data.ts";
import { coachProgress, rescheduleTask, undoRescheduleTask } from "../src/lib/plan-actions.ts";

const today = "2026-12-08";
const tomorrow = "2026-12-09";
const step = {
  id: "s", title: "Write outline", description: "", estimatedDuration: "20m",
  difficulty: Difficulty.Easy, type: TaskType.Action, isBreakable: false,
};
const plan: PlanResponse = {
  id: "g", goal: "Write an article", summary: "", motivationalQuote: "", createdAt: 1,
  phases: [{
    id: "c", title: "Outline", duration: "", description: "", status: "current",
    steps: [step, { ...step, id: "done", doneOn: today }],
  }],
};
const task: ScheduledTask = { id: "t", planId: "g", stepId: "s", date: today, done: false, order: 2, carriedFrom: "2026-12-07" };
const completed: ScheduledTask = { id: "complete", planId: "g", stepId: "done", date: today, done: true };
const change = { taskId: "t", planId: "g", from: today, to: tomorrow };

test("the coach reads actual goal progress and cannot offer a move for completed or active kickoff tasks", () => {
  const snapshot = coachProgress(plan, [task, completed, { ...task, id: "external", planId: "other" }], today, task.id, task.id);
  assert.deepEqual([snapshot.checkpointsDone, snapshot.checkpointsTotal, snapshot.tasksDone, snapshot.tasksTotal], [1, 2, 1, 2]);
  assert.deepEqual(snapshot.items.map(({ id, status, canMove }) => [id, status, canMove]), [
    ["t", "todo", false], ["complete", "done", false],
  ]);
  assert.equal(coachProgress(plan, [task], today).items[0].canMove, true);
});

test("an approved move preserves task identity and restores order and carry-over metadata on undo", () => {
  const receipt = rescheduleTask(plan, [task], change, today);
  assert.ok(receipt);
  assert.deepEqual(receipt.after, { ...task, date: tomorrow, order: 0, carriedFrom: undefined });
  assert.deepEqual(undoRescheduleTask(plan, [receipt.after], receipt, today), task);
  assert.equal(undoRescheduleTask(plan, [{ ...receipt.after, startedAt: "2026-12-08T09:00:00Z" }], receipt, today), undefined);
});

test("stale proposals, invalid dates, duplicates, started tasks and repeats cannot be moved", () => {
  assert.equal(rescheduleTask(plan, [{ ...task, date: tomorrow }], change, today), undefined);
  assert.equal(rescheduleTask(plan, [task], { ...change, to: "2026-02-30" }, today), undefined);
  assert.equal(rescheduleTask(plan, [task, { ...task, id: "duplicate", date: tomorrow }], change, today), undefined);
  assert.equal(rescheduleTask(plan, [{ ...task, startedAt: "2026-12-08T09:00:00Z" }], change, today), undefined);
  assert.equal(rescheduleTask(plan, [{ ...task, kind: "occurrence" }], change, today), undefined);
  assert.equal(rescheduleTask(plan, [task], { ...change, planId: "other" }, today), undefined);
});
