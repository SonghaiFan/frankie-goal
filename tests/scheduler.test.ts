import { test } from "node:test";
import assert from "node:assert/strict";
import { canBreakDown, describeRule, effortMinutes, parseFrequency, ruleDates, targetCount } from "../src/lib/scheduler.ts";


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

test("an hour or less is one sitting and is not broken down further", () => {
  assert.equal(effortMinutes("2 Hours"), 120);
  assert.equal(effortMinutes("1.5 小时"), 90);
  assert.equal(effortMinutes("两个小时"), 120);
  assert.equal(effortMinutes("半小时"), 30);
  assert.equal(effortMinutes("1 hour 30 min"), 90);
  assert.equal(effortMinutes("1-2 hours"), 120);
  assert.equal(effortMinutes("待估算"), undefined);
  assert.ok(effortMinutes("3 Days")! > 120);
  const step = (d: string, isBreakable = true) => ({ id: "s", title: "", description: "", estimatedDuration: d, difficulty: "Easy", type: "Action", isBreakable }) as Parameters<typeof canBreakDown>[0];
  assert.equal(canBreakDown(step("1 Hour")), false);
  assert.equal(canBreakDown(step("45 分钟")), false);
  assert.equal(canBreakDown(step("2 Hours")), true);
  assert.equal(canBreakDown(step("待估算")), true, "unknown effort may still be dug into");
  assert.equal(canBreakDown(step("3 Days", false)), true, "size decides, not the AI's flag");
});
