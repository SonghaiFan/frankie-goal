import { test } from "node:test";
import assert from "node:assert/strict";
import type { PlanResponse } from "../src/features/goals/types";
import { defaultPace, describePace, inferFromText } from "../src/lib/defaults.ts";

test("time budget and days are read from how the goal is written", () => {
  assert.deepEqual(inferFromText("三个月内完成作品集，每周五小时"), { weekdays: [1, 2, 3, 4, 5, 6, 0], dailyMinutes: 45 });
  assert.equal(inferFromText("每天 20 分钟背单词").dailyMinutes, 20);
  assert.equal(inferFromText("每天半小时练琴").dailyMinutes, 30);
  assert.deepEqual(inferFromText("工作日每天1小时"), { weekdays: [1, 2, 3, 4, 5], dailyMinutes: 60 });
  assert.equal(inferFromText("学会游泳").dailyMinutes, undefined);
});

test("pace needs no input and inherits from an ancestor", () => {
  const base = { summary: "", motivationalQuote: "", createdAt: 1, phases: [] };
  const root: PlanResponse = { ...base, id: "r", goal: "半马", pace: { dailyMinutes: 50, weekdays: [1, 3, 5] } };
  const child: PlanResponse = { ...base, id: "c", goal: "建立耐力", parentId: "r" };
  assert.deepEqual(defaultPace(child, [root, child]), { dailyMinutes: 50, weekdays: [1, 3, 5] });
  const fresh = defaultPace({ ...base, id: "x", goal: "学会游泳" }, []);
  assert.equal(describePace(fresh), "每天约 30 分钟");
  assert.equal(describePace({ dailyMinutes: 45, weekdays: [1, 2, 3, 4, 5] }), "工作日约 45 分钟");
});
