"use client";
import { useEffect, useState } from "react";
import { NextAction } from "@/components/NextAction";
import { GanttView } from "@/components/GanttView";
import { SlipNotice } from "@/components/SlipNotice";
import { AppNavigation } from "@/components/AppNavigation";
import { TimeBlockView } from "@/components/TimeBlockView";
import { ScheduledTasks } from "@/components/ScheduledTasks";
import { SaveIndicator } from "@/components/SaveIndicator";
import { Button } from "@/components/ui/button";
import { useStore } from "@/lib/store";
import { localDate, parseLocalDate } from "@/lib/goal-data";
import { useDatasets } from "@/hooks/useDatasets";
import { toast } from "sonner";
import { ask } from "@/lib/ask";
import { CalendarDays, ChevronDown } from "lucide-react";

export default function PlanPage() {
  const data = useStore((s) => s.data),
    setData = useStore((s) => s.setData),
    importData = useStore((s) => s.importData);
  const [mounted, setMounted] = useState(false);
  const [view, setView] = useState<"list" | "gantt">("list");
  const { datasets } = useDatasets();
  useEffect(() => setMounted(true), []);
  function changeDate(value: string, isStart: boolean) {
    if (!data || !value) return;
    try {
      setData({
        ...data,
        dateRange: {
          ...data.dateRange,
          [isStart ? "from" : "to"]: parseLocalDate(value),
        },
      });
    } catch (e) {
      toast.error((e as Error).message);
    }
  }
  async function loadExample(filename: string) {
    if (!filename) return;
    if (
      !(await ask("示例会替换时间块笔记，目标和日程保留。", "加载示例"))
    )
      return;
    try {
      const response = await fetch(`/data/${encodeURIComponent(filename)}`);
      if (!response.ok) throw new Error("示例加载失败");
      importData(await response.json());
      toast.success("已加载示例");
    } catch (e) {
      toast.error((e as Error).message);
    }
  }
  return (
    <>
      <AppNavigation />
      <main className="mx-auto max-w-6xl px-5 md:px-8 pt-6 pb-24 space-y-16">
        {!mounted ? null : (
          <>
            <div className="space-y-4"><SlipNotice /><NextAction /></div>
            <section className="space-y-6">
              <div role="tablist" aria-label="日程视图" className="inline-flex rounded-lg bg-ink/5 p-1 text-sm">
                {([["list", "列表"], ["gantt", "甘特"]] as const).map(([v, l]) => (
                  <button key={v} role="tab" aria-selected={view === v} onClick={() => setView(v)}
                    className={`rounded-md px-3 py-1.5 font-semibold ${view === v ? "bg-white text-ink shadow-sm" : "text-muted-foreground hover:text-ink"}`}>{l}</button>
                ))}
              </div>
              {view === "list" ? <ScheduledTasks /> : <GanttView />}
            </section>
            <details className="group/cal">
              <summary className="flex cursor-pointer list-none items-center gap-2 text-sm font-semibold text-muted-foreground hover:text-ink">
                <CalendarDays size={16} /> 时间日历
                <ChevronDown size={14} className="transition-transform group-open/cal:rotate-180" />
              </summary>
              <div className="mt-6 space-y-4">
                {data && (
                  <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                    <input aria-label="开始日期" type="date" value={localDate(data.dateRange.from)}
                      onChange={(e) => changeDate(e.target.value, true)}
                      className="rounded-md border border-transparent bg-transparent px-1 py-1 hover:border-ink/20 focus:border-ink focus:outline-none" />
                    <span>→</span>
                    <input aria-label="结束日期" type="date" value={localDate(data.dateRange.to)}
                      onChange={(e) => changeDate(e.target.value, false)}
                      className="rounded-md border border-transparent bg-transparent px-1 py-1 hover:border-ink/20 focus:border-ink focus:outline-none" />
                    {datasets.length > 0 && (
                      <select aria-label="加载示例" defaultValue=""
                        onChange={(e) => { void loadExample(e.target.value); e.target.value = ""; }}
                        className="ml-auto rounded-md bg-transparent px-1 py-1 text-sm hover:text-ink">
                        <option value="">示例…</option>
                        {datasets.map((d) => <option key={d.id} value={d.filename}>{d.title}</option>)}
                      </select>
                    )}
                    <SaveIndicator />
                  </div>
                )}
                {data ? (
                  <TimeBlockView dateRange={data.dateRange} />
                ) : (
                  <Button
                    variant="outline"
                    onClick={() => {
                      const from = new Date();
                      from.setHours(0, 0, 0, 0);
                      setData({
                        dateRange: { from, to: new Date(from.getFullYear(), from.getMonth() + 1, 0) },
                        metadata: {},
                      });
                    }}
                  >
                    打开本月日历
                  </Button>
                )}
              </div>
            </details>
          </>
        )}
      </main>
    </>
  );
}
