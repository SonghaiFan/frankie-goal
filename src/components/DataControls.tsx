"use client";
import { useRef } from "react";
import { Download, Upload } from "lucide-react";
import { useStore } from "@/lib/store";
import { toast } from "sonner";
import { ask } from "@/lib/ask";

const iconButton = "grid h-9 w-9 place-items-center rounded-lg text-muted-foreground hover:bg-ink/5 hover:text-ink";

export function DataControls() {
  const input = useRef<HTMLInputElement>(null),
    exportData = useStore((s) => s.exportData),
    importData = useStore((s) => s.importData);
  function download() {
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(exportData(), null, 2)], {
        type: "application/json",
      }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = `franklin-goal-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return (
    <div className="flex">
      <button type="button" className={iconButton} onClick={download} aria-label="导出备份" title="导出备份">
        <Download size={16} />
      </button>
      <button type="button" className={iconButton} onClick={() => input.current?.click()} aria-label="导入数据" title="导入数据">
        <Upload size={16} />
      </button>
      <input
        ref={input}
        aria-label="导入 JSON 数据"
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
            if (
              !(await ask("导入会替换时间规划；完整备份还会替换目标和日程。", "导入"))
            )
              return;
            importData(data);
            toast.success("导入完成");
          } catch (error) {
            toast.error(error instanceof Error ? error.message : "导入失败");
          }
        }}
      />
    </div>
  );
}
