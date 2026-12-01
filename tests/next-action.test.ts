import { test } from "node:test";
import assert from "node:assert/strict";
import { nextAction } from "../src/lib/next-action.ts";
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
test("today's list is followed in order; habit runs count only on their day", () => {
  const a = { ...task, id: "a", date: "2026-10-29", order: 1 }, b = { ...task, id: "b", date: "2026-10-29", order: 0 };
  assert.equal(nextAction([a, b], "2026-10-29")?.id, "b");
  const run = { ...task, id: "run", kind: "occurrence" as const, seriesId: "goal:h", date: "2026-10-28" };
  assert.equal(nextAction([run], "2026-10-29"), undefined);
  assert.equal(nextAction([{ ...run, date: "2026-10-29", skipped: true }], "2026-10-29"), undefined);
});
