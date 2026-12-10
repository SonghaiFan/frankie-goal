"use client";
import { useRef } from "react";
import { Upload } from "lucide-react";
import { useStore } from "@/lib/store";
import { coachSay } from "@/lib/coach-feedback";
import { exportConversation } from "@/lib/goal-data";
import { getCopy } from "@/lib/i18n";

const button = "inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2 text-sm font-semibold text-muted-foreground hover:bg-ink/5 hover:text-ink";
const iconButton = "masthead-icon-btn";

export function downloadConversation(threadId: string) {
  const c = getCopy(useStore.getState().language).data;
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
    coachSay(c.exportedToast);
  } catch (error) {
    coachSay(error instanceof Error ? error.message : c.exportFailed);
  }
}

export function DataControls({ compact = false }: { compact?: boolean } = {}) {
  const input = useRef<HTMLInputElement>(null);
  const language = useStore((s) => s.language);
  const c = getCopy(language).data;
  return (
    <div className={compact ? "inline-flex items-center" : "flex flex-wrap gap-1"}>
      <button
        type="button"
        className={compact ? iconButton : button}
        onClick={() => input.current?.click()}
        aria-label={c.importBtn}
        title={c.importBtn}
      >
        <Upload size={compact ? 14 : 15} aria-hidden />
        {!compact && ` ${c.importBtn}`}
      </button>
      <input
        ref={input}
        aria-label={c.importFileAria}
        type="file"
        accept=".json,application/json"
        className="hidden"
        onChange={async (e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (!file) return;
          const copy = getCopy(useStore.getState().language).data;
          try {
            if (file.size > 10 * 1024 * 1024)
              throw new Error(copy.fileTooLarge);
            const data = JSON.parse(await file.text());
            const imported = useStore.getState().importConversation(data);
            if (imported) useStore.getState().reconcileToday(true);
            coachSay(imported ? copy.importedToast : copy.alreadyExistsToast);
          } catch (error) {
            coachSay(error instanceof Error ? error.message : copy.importFailed);
          }
        }}
      />
    </div>
  );
}
