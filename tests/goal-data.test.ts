import { test } from "node:test";
import assert from "node:assert/strict";
import { addConversation, exportConversation, localDate, parseConversation, parseLocalDate, validatePlan } from "../src/lib/goal-data.ts";

const goal = {
  id: "g", goal: "目标", summary: "", motivationalQuote: "", createdAt: 1,
  phases: [
    { id: "c1", title: "第一章", description: "", duration: "", outcome: "能跑 3 公里", estimatedDays: 7,
      steps: [{ id: "s", title: "关卡", description: "", estimatedDuration: "1 小时", difficulty: "Easy", type: "Action", isBreakable: true }] },
    { id: "c2", title: "第二章", description: "", duration: "", steps: [] },
  ],
};
const task = { id: "t", planId: "g", stepId: "s", date: "2026-10-28", done: false };
const thread = {
  id: "chat", planId: "g", messages: [{ role: "user", text: "星期五有空。" }], draft: "再补充一点",
  remarks: [{ id: "r", after: 1, text: "划掉了。" }],
};
const draft = { id: "draft", messages: [], draft: "第二个目标" };
const file = { version: 1, thread, plan: goal, tasks: [task] };
const draftFile = { version: 1, thread: draft, plan: null, tasks: [] };
const empty = { plans: [], tasks: [], coachThreads: [] };

test("a goal fresh from the AI gets its path: first chapter current, the rest locked", () => {
  const plan = validatePlan(goal);
  assert.deepEqual(plan.phases.map((p) => p.status), ["current", "locked"]);
  assert.equal(plan.phases[0].outcome, "能跑 3 公里");
});

test("a conversation roundtrips with its plan, progress, messages and coach remarks", () => {
  const incoming = { ...file, plan: { ...goal, context: "Fridays only" },
    tasks: [{ ...task, done: true, order: 0, carriedFrom: "2026-10-27", completesStep: true }] };
  const current = addConversation(empty, draftFile)!;
  const workspace = addConversation(current, incoming)!;
  const saved = exportConversation(workspace, thread.id);
  assert.deepEqual(parseConversation(JSON.parse(JSON.stringify(saved))), parseConversation(incoming));
  assert.deepEqual(exportConversation(workspace, draft.id), draftFile);
  assert.deepEqual(addConversation(current, saved), workspace);
});

test("only the current single-conversation format is read", () => {
  assert.throws(() => parseConversation({ version: 2, plans: [goal], tasks: [task], coachThreads: [thread] }));
  assert.throws(() => parseConversation({ ...file, thread: [thread, draft] }));
  assert.throws(() => parseConversation({ ...file, plan: [goal] }));
  assert.throws(() => parseConversation(goal));
});

test("dates are local calendar days", () => {
  assert.throws(() => parseLocalDate("2026-02-30"));
  assert.equal(localDate(parseLocalDate("2026-10-28")), "2026-10-28");
});

test("a conversation's plan and tasks must belong together", () => {
  const bad = { ...goal, phases: [{ ...goal.phases[0], steps: [{ ...goal.phases[0].steps[0], difficulty: "Unknown" }] }] };
  assert.throws(() => parseConversation({ ...file, plan: bad, tasks: [] }));
  assert.throws(() => parseConversation({ ...file, plan: null, tasks: [] }), /对话引用/);
  assert.throws(() => parseConversation({ ...draftFile, tasks: [task] }), /关卡不存在/);
  assert.throws(() => parseConversation({ ...file, tasks: [{ ...task, planId: "another" }] }), /关卡不存在/);
  assert.throws(() => parseConversation({ ...file, tasks: [{ ...task, kind: "milestone" }] }));
});

test("duplicate tasks and repeat runs reject; a checkpoint may recur across days", () => {
  assert.throws(() => parseConversation({ ...file, tasks: [task, { ...task, date: "2026-10-29" }] }));
  const run = { ...task, kind: "occurrence", seriesId: "g:s", occurrence: "2026-10-28" };
  assert.throws(() => parseConversation({ ...file, tasks: [run, { ...run, id: "t2" }] }));
  const days = parseConversation({ ...file, tasks: [task, { ...task, id: "t2", date: "2026-10-29", order: 0 }] });
  assert.equal(days.tasks.length, 2);
});

test("import preserves an existing conversation and rejects cross-conversation task collisions", () => {
  const current = addConversation(empty, file)!;
  assert.equal(addConversation(current, { ...file, plan: { ...goal, goal: "另一个标题" } }), undefined);
  assert.equal(addConversation(current, { ...file, thread: { ...thread, id: "another" } }), undefined);
  assert.throws(() => addConversation(current, {
    ...file, plan: { ...goal, id: "another" },
    thread: { ...thread, id: "another", planId: "another" },
    tasks: [{ ...task, planId: "another" }],
  }), /任务标识重复/);
  assert.equal(current.tasks[0].done, false);
  assert.equal(current.plans[0].goal, goal.goal);
});
