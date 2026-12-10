import assert from "node:assert/strict";
import { test } from "node:test";
import { coachBlocks, inlineTokens, stripMarkdown } from "../src/lib/coach-markdown.ts";

test("bold tolerates spaces and CJK punctuation inside the markers", () => {
  assert.deepEqual(inlineTokens("先拿下：** 「预约并确认 PTE 模考时间」 **（10 分钟）"), [
    { kind: "text", text: "先拿下：" },
    { kind: "strong", text: "「预约并确认 PTE 模考时间」" },
    { kind: "text", text: "（10 分钟）" },
  ]);
  assert.deepEqual(inlineTokens("**第 1 周（当前章） **：摸底"), [
    { kind: "strong", text: "第 1 周（当前章）" },
    { kind: "text", text: "：摸底" },
  ]);
});

test("a dangling marker mid-typing never shows as raw syntax", () => {
  assert.deepEqual(inlineTokens("现在就打开 **明天内的"), [{ kind: "text", text: "现在就打开 明天内的" }]);
});

test("bullet lines group into a list between paragraphs", () => {
  const blocks = coachBlocks("节奏如下：\n- **第 1 周**：摸底\n- **第 2–3 周**：主攻\n\n听话，先做这一步。");
  assert.deepEqual(blocks, [
    { kind: "p", lines: ["节奏如下："] },
    { kind: "ul", items: ["**第 1 周**：摸底", "**第 2–3 周**：主攻"] },
    { kind: "p", lines: ["听话，先做这一步。"] },
  ]);
});

test("previews flatten markdown to one clean line", () => {
  assert.equal(stripMarkdown("- ** 第 1 周 **：摸底\n- `模考`"), "第 1 周：摸底 模考");
});
