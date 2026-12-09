import { test } from "node:test";
import assert from "node:assert/strict";
import { nextAction, pullNextAction } from "../src/lib/next-action.ts";
import type { PlanResponse } from "../src/features/goals/types";
import type { ScheduledTask } from "../src/lib/goal-data";
const task = {id:"old",planId:"goal",stepId:"s",date:"2026-10-20",done:false};
test("missed days remain actionable; future items and old leftovers are not picked",()=>{
  assert.equal(nextAction([task],"2026-10-29")?.id,"old");
  assert.equal(nextAction([{...task,date:"2026-11-01"}],"2026-10-29"),undefined);
  assert.equal(nextAction([{...task,date:"2026-10-29",carriedFrom:"2026-10-20"}],"2026-10-29"),undefined, "stale leftovers wait at the end");
});
test("an unfinished started action can be resumed without erasing completed work",()=>{
  const started={...task,id:"started",date:"2026-10-28",startedAt:"2026-10-28T10:00:00Z"};
  assert.equal(nextAction([task,started],"2026-10-29")?.id,"started");
  assert.equal(nextAction([{...task,done:true},{...started,done:true}],"2026-10-29"),undefined);
});
test("undoing another item does not interrupt an active focus", () => {
  const today = "2026-10-29";
  const reopened = { ...task, date: today, order: 0, startedAt: "2026-10-29T10:00:00Z" };
  const focused = { ...task, id: "focus", date: today, order: 1, startedAt: "2026-10-29T11:00:00Z" };
  assert.equal(nextAction([reopened, focused], today)?.id, reopened.id);
  assert.equal(nextAction([reopened, focused], today, focused.id)?.id, focused.id);
  assert.equal(nextAction([reopened, { ...focused, done: true }], today, focused.id)?.id, reopened.id);
});
test("today's list is followed in order; habit runs count only on their day", () => {
  const a = { ...task, id: "a", date: "2026-10-29", order: 1 }, b = { ...task, id: "b", date: "2026-10-29", order: 0 };
  assert.equal(nextAction([a, b], "2026-10-29")?.id, "b");
  const run = { ...task, id: "run", kind: "occurrence" as const, seriesId: "goal:h", date: "2026-10-28" };
  assert.equal(nextAction([run], "2026-10-29"), undefined);
  assert.equal(nextAction([{ ...run, date: "2026-10-29", skipped: true }], "2026-10-29"), undefined);
});

test("after today's work, pull one scheduled task forward without moving habits or duplicating entries", () => {
  const today = "2026-10-29";
  const tomorrow = "2026-10-30";
  const plan = {
    id: "goal", plannedThrough: tomorrow,
    phases: [{ id: "chapter", status: "current", steps: [{ id: "a" }, { id: "b" }] }],
  } as PlanResponse;
  const first = { ...task, id: "first", stepId: "a", date: tomorrow, minutes: 45, order: 1 };
  const second = { ...task, id: "second", stepId: "b", date: tomorrow, minutes: 60, order: 2 };
  const habit: ScheduledTask = { ...task, id: "habit", date: tomorrow, kind: "occurrence", occurrence: tomorrow };
  const done = { ...task, date: today, done: true, order: 3 };
  const tasks = [second, habit, done, first];

  assert.equal(pullNextAction([plan], [...tasks, { ...done, done: false }], today), undefined);
  const pulled = pullNextAction([plan], tasks, today)!;
  assert.deepEqual(nextAction(pulled, today), { ...first, date: today, order: 4 });
  assert.equal(pulled.length, tasks.length);
  assert.equal(pulled.find((t) => t.id === "habit"), habit);
  assert.equal(pullNextAction([plan], pulled, today), undefined);

  const afterCompletion = pulled.map((t) => t.id === first.id ? { ...t, done: true } : t);
  const again = pullNextAction([plan], afterCompletion, today)!;
  assert.deepEqual(nextAction(again, today), { ...second, date: today, order: 5 });
});
