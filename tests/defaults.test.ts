import { test } from "node:test";
import assert from "node:assert/strict";
import { defaultPace, describePace, inferFromText } from "../src/lib/defaults.ts";

test("time budget and days are read from how the goal is written", () => {
  assert.deepEqual(inferFromText("三个月内完成作品集，每周五小时"), { weekdays: [1, 2, 3, 4, 5, 6, 0], dailyMinutes: 45 });
  assert.equal(inferFromText("每天 20 分钟背单词").dailyMinutes, 20);
  assert.equal(inferFromText("每天半小时练琴").dailyMinutes, 30);
  assert.deepEqual(inferFromText("工作日每天1小时"), { weekdays: [1, 2, 3, 4, 5], dailyMinutes: 60 });
  assert.equal(inferFromText("学会游泳").dailyMinutes, undefined);
});

test("pace uses the goal's availability or defaults to 30 minutes daily", () => {
  assert.deepEqual(defaultPace("周末每天 50 分钟游泳"), { dailyMinutes: 50, weekdays: [6, 0] });
  assert.equal(describePace(defaultPace("学会游泳")), "每天约 30 分钟");
  assert.equal(describePace({ dailyMinutes: 45, weekdays: [1, 2, 3, 4, 5] }), "工作日约 45 分钟");
});
