import { test } from "node:test";
import assert from "node:assert/strict";
import type { PlanResponse } from "../src/features/goals/types";
import { defaultSettings, describeSettings, inferFromText } from "../src/lib/defaults.ts";

test("time budget and days are read from how the goal is written", () => {
  assert.deepEqual(inferFromText("三个月内完成作品集，每周五小时"), { weekdays: [1, 2, 3, 4, 5, 6, 0], dailyMinutes: 45 });
  assert.equal(inferFromText("每天 20 分钟背单词").dailyMinutes, 20);
  assert.equal(inferFromText("每天半小时练琴").dailyMinutes, 30);
  assert.deepEqual(inferFromText("工作日每天1小时"), { weekdays: [1, 2, 3, 4, 5], dailyMinutes: 60 });
  assert.equal(inferFromText("学会游泳").dailyMinutes, undefined);
});

test("defaults need no input and inherit from a planned ancestor", () => {
  const base = { summary: "", motivationalQuote: "", createdAt: 1, phases: [] };
  const root: PlanResponse = { ...base, id: "r", goal: "半马", planning: { startDate: "2026-12-01", endDate: "2026-12-20", dailyMinutes: 50, taskMinutes: 25, weekdays: [1, 3, 5], mode: "rolling" } };
  const child: PlanResponse = { ...base, id: "c", goal: "建立耐力", parentId: "r" };
  const today = new Date("2026-12-03T09:00:00");
  const s = defaultSettings(child, [root, child], today);
  assert.equal(s.startDate, "2026-12-03");
  assert.equal(s.endDate, "2026-12-20");
  assert.equal(s.dailyMinutes, 50);
  assert.deepEqual(s.weekdays, [1, 3, 5]);
  const fresh = defaultSettings({ ...base, id: "x", goal: "学会游泳" }, [], today);
  assert.deepEqual([fresh.startDate, fresh.endDate, fresh.dailyMinutes, fresh.mode], ["2026-12-03", "2026-12-16", 30, "rolling"]);
  assert.equal(describeSettings(fresh), "接下来 2 周，每天约 30 分钟，每天都行");
  assert.equal(describeSettings(s), "接下来 18 天，每天约 50 分钟，周一、三、五");
});
