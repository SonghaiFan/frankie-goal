import { test } from "node:test";
import assert from "node:assert/strict";
import { COPY, getCopy } from "../src/lib/i18n.ts";
import { describeRule, parseFrequency } from "../src/lib/scheduler.ts";

function walkKeys(obj: unknown, prefix = ""): string[] {
  if (typeof obj !== "object" || obj === null || Array.isArray(obj)) return [prefix];
  return Object.entries(obj).flatMap(([k, v]) => walkKeys(v, prefix ? `${prefix}.${k}` : k));
}

test("zh and en i18n dictionaries have identical keys and non-empty copy", () => {
  const zhKeys = walkKeys(COPY.zh).sort();
  const enKeys = walkKeys(COPY.en).sort();
  assert.deepEqual(enKeys, zhKeys);
  assert.ok(zhKeys.length > 100);
  assert.ok(COPY.zh.paddle.stampQuips.length >= 3);
  assert.ok(COPY.en.paddle.stampQuips.length >= 3);
  assert.equal(getCopy("zh"), COPY.zh);
  assert.equal(getCopy("en"), COPY.en);
  // Ensure English copy does not accidentally leak Chinese characters.
  for (const [section, value] of Object.entries(COPY.en)) {
    const serialized = JSON.stringify(value);
    assert.ok(!/[\u4e00-\u9fff]/.test(serialized), `Chinese character leaked in COPY.en.${section}`);
  }
});

test("describeRule formats recurrence rules in both Chinese and English", () => {
  const rule = parseFrequency("每周三次", 30, "2026-12-01", "2026-12-31")!;
  assert.equal(describeRule(rule), "每周 3 次 · 30′ · 至 12/31");
  assert.equal(describeRule(rule, "en"), "3x/wk · 30′ · until 12/31");
});
