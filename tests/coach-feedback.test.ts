import assert from "node:assert/strict";
import { test } from "node:test";
import { coachSay, dismissCoachNotice, useCoachFeedback } from "../src/lib/coach-feedback.ts";

test("a coach confirmation can be cancelled without losing an earlier undo", () => {
  useCoachFeedback.setState({ notices: [] });
  const events: string[] = [];
  const current = () => useCoachFeedback.getState().notices[0];
  coachSay("已取消安排。", { action: { label: "撤销", run: () => events.push("undone") } });
  coachSay("提醒");
  coachSay("确定导入？", {
    action: { label: "导入", run: () => events.push("imported") },
    onDismiss: () => events.push("cancelled"),
  });
  assert.equal(current().text, "确定导入？");
  dismissCoachNotice(current().id);
  dismissCoachNotice(current().id, true);
  assert.deepEqual(events, ["cancelled", "undone"]);
  assert.equal(current(), undefined);
});
