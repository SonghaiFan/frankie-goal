"use client";
import { useRef } from "react";
import { Upload } from "lucide-react";
import { useStore } from "@/lib/store";
import { coachSay } from "@/lib/coach-feedback";
import { exportConversation } from "@/lib/goal-data";

const button = "inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2 text-sm font-semibold text-muted-foreground hover:bg-ink/5 hover:text-ink";

export function downloadConversation(threadId: string) {
  try {
    const backup = exportConversation(useStore.getState(), threadId);
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(backup, null, 2)], {
        type: "application/json",
      }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = `frankie-goal-${threadId.replace(/[^a-z0-9_-]/gi, "-").slice(0, 64)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    coachSay("对话已导出。");
  } catch (error) {
    coachSay(error instanceof Error ? error.message : "导出失败，请重试。");
  }
}

export function DataControls() {
  const input = useRef<HTMLInputElement>(null);
  return (
    <div className="flex flex-wrap gap-1">
      <button type="button" className={button} onClick={() => input.current?.click()}>
        <Upload size={15} aria-hidden /> 导入对话
      </button>
      <input
        ref={input}
        aria-label="导入 JSON 对话"
        type="file"
        accept=".json,application/json"
        className="hidden"
        onChange={async (e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (!file) return;
          try {
            if (file.size > 10 * 1024 * 1024)
              throw new Error("文件不能超过 10 MB");
            const data = JSON.parse(await file.text());
            const imported = useStore.getState().importConversation(data);
            if (imported) useStore.getState().reconcileToday(true);
            coachSay(imported ? "对话已导入。" : "这段对话已存在，已保留本地版本。");
          } catch (error) {
            coachSay(error instanceof Error ? error.message : "导入失败，请重试。");
          }
        }}
      />
    </div>
  );
}
