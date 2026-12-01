"use client";
import { useMemo, useState, useEffect, useRef } from "react";
import { resolveDecomposition } from "@/lib/decomposition";
import { useRouter } from "next/navigation";
import type { PlanResponse } from "@/features/goals/types";
import { useStore } from "@/lib/store";
import { localDate, parseLocalDate } from "@/lib/goal-data";
import {
  remainingStepIds,
  validateDailyDraft,
  taskMinutes,
  validateSettings,
  type DailyDraft,
  type DailySettings,
} from "@/lib/daily-plan";
import { Button } from "./ui/button";
import { CalendarRange, Check, Loader2, RotateCcw } from "lucide-react";
import { toast } from "sonner";
const WEEKDAYS = [
  { value: 1, label: "一" },
  { value: 2, label: "二" },
  { value: 3, label: "三" },
  { value: 4, label: "四" },
  { value: 5, label: "五" },
  { value: 6, label: "六" },
  { value: 0, label: "日" },
];
function initialSettings(): DailySettings {
  const today = new Date(),
    end = new Date(today);
  end.setDate(end.getDate() + 13);
  return {
    startDate: localDate(today),
    endDate: localDate(end),
    mode: "rolling",
    dailyMinutes: 60,
    taskMinutes: 30,
    weekdays: [1, 2, 3, 4, 5, 6, 0],
  };
}
export function DailyPlanBuilder({ plan }: { plan: PlanResponse }) {
  const pending = useRef<AbortController | null>(null);
  useEffect(
    () => () => {
      pending.current?.abort();
    },
    [],
  );
  const router = useRouter(),
    tasks = useStore((s) => s.tasks),
    plans = useStore((s) => s.plans),
    apply = useStore((s) => s.applyDailyPlan);
  const [settings, setSettings] = useState<DailySettings>(
      () => plan.planning ? { ...plan.planning, mode: plan.planning.mode ?? "rolling", taskMinutes: plan.planning.taskMinutes ?? Math.min(30, plan.planning.dailyMinutes) } : initialSettings(),
    ),
    [draft, setDraft] = useState<DailyDraft | null>(null),
    [loading, setLoading] = useState(false),
    [error, setError] = useState("");
  const decomposition = useMemo(() => {
    try { return resolveDecomposition(plan, plans); } catch { return null; }
  }, [plan, plans]);
  const existing = tasks.filter((t) => t.planId === plan.id),
    completed = existing.filter((t) => t.done),
    remaining = remainingStepIds(plan, tasks);
  const validationError = useMemo(() => {
    if (!draft) return "";
    try {
      validateDailyDraft(plan, draft, tasks, plans);
      return "";
    } catch (e) {
      return (e as Error).message;
    }
  }, [plan, draft, tasks, plans]);
  function change(update: Partial<DailySettings>) {
    setSettings((s) => ({ ...s, ...update }));
    setDraft(null);
    setError("");
  }
  async function generate() {
    try {
      validateSettings(settings);
    } catch (e) {
      setError((e as Error).message);
      return;
    }
    setLoading(true);
    setError("");
    setDraft(null);
    try {
      const current = useStore.getState();
      pending.current = new AbortController();
      const response = await fetch("/api/daily-plan", {
        method: "POST",
        signal: pending.current.signal,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          plan,
          settings,
          plans: current.plans,
          tasks: current.tasks,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "每日计划生成失败");
      validateDailyDraft(
        plan,
        data.draft,
        useStore.getState().tasks,
        useStore.getState().plans,
      );
      setDraft(data.draft);
    } catch (e) {
      setError(e instanceof Error ? e.message : "每日计划生成失败");
    } finally {
      setLoading(false);
    }
  }
  const days = draft
    ? [...new Set(draft.actions.map((a) => a.date))].sort()
    : [];
  function edit(index: number, update: Partial<DailyDraft["actions"][number]>) {
    setDraft((d) =>
      d
        ? {
            ...d,
            actions: d.actions.map((a, i) =>
              i === index ? { ...a, ...update } : a,
            ),
          }
        : null,
    );
  }
  const field = "rounded-md border-b-2 border-ink/20 bg-transparent px-1 font-bold tabular-nums text-ink hover:border-ink focus:border-paddle focus:outline-none";
  const planned = draft ? draft.actions.reduce((n, a) => n + a.minutes, 0) : 0;
  return (
    <section aria-label="生成每日计划" className="space-y-8 pt-4">
      <header className="flex items-baseline gap-3">
        <h2 className="text-2xl font-extrabold tracking-tight">排进日历</h2>
        {existing.length > 0 && (
          <a href="/plan" className="text-sm tabular-nums text-muted-foreground hover:text-ink" title="已完成 / 已安排">
            {completed.length}/{existing.length} ✓
          </a>
        )}
      </header>

      {(remaining.length > 0 || draft) && <fieldset disabled={loading} className="space-y-5">
        <div role="radiogroup" aria-label="规划方式" className="inline-flex rounded-lg bg-ink/5 p-1 text-sm">
          {([["rolling", "先做能做的"], ["strict", "截止前做完"]] as const).map(([value, label]) => {
            const on = (settings.mode ?? "rolling") === value;
            return (
              <button key={value} type="button" role="radio" aria-checked={on}
                title={value === "rolling" ? "滚动规划：先排这一期能做的，其余保留" : "严格截止：本期内排完全部"}
                onClick={() => change({ mode: value })}
                className={`rounded-md px-3 py-1.5 font-semibold transition-colors ${on ? "bg-white text-ink shadow-sm" : "text-muted-foreground hover:text-ink"}`}>
                {label}
              </button>
            );
          })}
        </div>

        <p className="text-lg leading-[2.4] text-muted-foreground">
          从{" "}
          <input aria-label="每日计划开始日期" type="date" value={settings.startDate}
            onChange={(e) => change({ startDate: e.target.value })} className={field} />
          {" "}到{" "}
          <input aria-label="每日计划结束日期" type="date" value={settings.endDate}
            onChange={(e) => change({ endDate: e.target.value })} className={field} />
          ，每天{" "}
          <input aria-label="每天可投入分钟" type="number" min={5} max={480} step={5} value={settings.dailyMinutes}
            onChange={(e) => change({ dailyMinutes: Number(e.target.value), taskMinutes: Math.min(settings.taskMinutes ?? 30, Math.max(5, Number(e.target.value))) })}
            className={`${field} w-16 text-center`} />
          {" "}分钟，每件不超过{" "}
          <input aria-label="任务颗粒度分钟" title="每个行动的最长时长" type="number" min={5} max={settings.dailyMinutes} step={5} value={settings.taskMinutes ?? 30}
            onChange={(e) => change({ taskMinutes: Number(e.target.value) })}
            className={`${field} w-14 text-center`} />
          {" "}分钟。
        </p>

        <div className="flex flex-wrap items-center gap-1.5" aria-label="可安排的星期">
          {WEEKDAYS.map((day) => {
            const on = settings.weekdays.includes(day.value);
            return (
              <label key={day.value}
                className={`grid h-9 w-9 cursor-pointer place-items-center rounded-full text-sm font-semibold transition-colors ${on ? "bg-ink text-paper" : "text-muted-foreground hover:bg-ink/5"}`}>
                <input aria-label={`安排星期${day.label}`} type="checkbox" className="sr-only" checked={on}
                  onChange={(e) => change({ weekdays: e.target.checked ? [...settings.weekdays, day.value] : settings.weekdays.filter((d) => d !== day.value) })} />
                {day.label}
              </label>
            );
          })}
        </div>

        <details className="group/ctx max-w-3xl">
          <summary className="cursor-pointer list-none text-sm font-semibold text-muted-foreground hover:text-ink">
            <span className="group-open/ctx:hidden">＋ 现状与进展标准</span>
            <span className="hidden group-open/ctx:inline">－ 现状与进展标准</span>
          </summary>
          <div className="mt-3 grid gap-4 sm:grid-cols-2">
            <textarea aria-label="当前情况" maxLength={2000} rows={2} value={settings.currentSituation || ""}
              onChange={(e) => change({ currentSituation: e.target.value })} placeholder="现在：还没测过水平，每天能专注半小时"
              className="w-full resize-none border-0 border-b border-ink/15 bg-transparent py-2 text-sm placeholder:text-ink/30 focus:border-ink focus:outline-none focus:ring-0" />
            <textarea aria-label="目标验收标准" maxLength={2000} rows={2} value={settings.successCriteria || ""}
              onChange={(e) => change({ successCriteria: e.target.value })} placeholder="算进展：完成一次诊断，找出两个薄弱点"
              className="w-full resize-none border-0 border-b border-ink/15 bg-transparent py-2 text-sm placeholder:text-ink/30 focus:border-ink focus:outline-none focus:ring-0" />
          </div>
        </details>
      </fieldset>}

      {!draft && (
        <div className="flex flex-wrap items-center gap-3">
          {remaining.length > 0 && <Button variant="paddle" size="lg" onClick={() => void generate()} disabled={loading}
            title={existing.length ? "替换未完成的日程，已完成的保留" : undefined}>
            {loading ? <Loader2 className="animate-spin" /> : <CalendarRange />}
            {loading ? "排期中" : existing.length ? "重新排（保留已完成）" : "生成每日计划"}
          </Button>}
          {!remaining.length && plan.phases.some((p) => p.steps.length) && (
            <span className="text-sm text-muted-foreground">全部完成 ✓</span>
          )}
        </div>
      )}

      {error && <p role="alert" className="text-sm font-medium text-paddle-dark">{error}</p>}

      {!draft && plan.horizon && (
        <div className="max-w-3xl space-y-1 border-l-2 border-paddle pl-4 text-sm">
          <p className="font-semibold">{plan.horizon.outcome}</p>
          <p className="text-muted-foreground tabular-nums">
            复盘 {plan.horizon.reviewDate}
            {!!plan.horizon.remainingWork.length && <> · <span title={plan.horizon.remainingWork.map((w) => `${w.title}：${w.reason}`).join("\n")}>留到以后 {plan.horizon.remainingWork.length} 项</span></>}
          </p>
        </div>
      )}

      {draft && (
        <div className="space-y-8">
          <div className="max-w-3xl space-y-2">
            <p className="text-sm tabular-nums text-muted-foreground">
              <strong className="text-ink">{draft.actions.length}</strong> 个行动 · <strong className="text-ink">{days.length}</strong> 天 · <strong className="text-ink">{planned}</strong>/{draft.capacityMinutes} 分钟
            </p>
            {draft.horizon && (
              <div className="border-l-2 border-paddle pl-4 text-sm space-y-1">
                <p className="font-semibold">{draft.horizon.outcome}</p>
                <p className="text-muted-foreground">复盘 {draft.horizon.reviewDate}</p>
                {!!draft.horizon.remainingWork.length && (
                  <details>
                    <summary className="cursor-pointer text-muted-foreground hover:text-ink">留到以后 · {draft.horizon.remainingWork.length}</summary>
                    <ul className="mt-2 space-y-1 text-muted-foreground">
                      {draft.horizon.remainingWork.map((w, i) => <li key={i}><strong className="text-ink">{w.title}</strong> — {w.reason}{w.estimatedMinutes !== null && ` · ~${w.estimatedMinutes}′`}</li>)}
                    </ul>
                  </details>
                )}
              </div>
            )}
            {draft.assumptions.length > 0 && (
              <details className="text-sm">
                <summary className="cursor-pointer text-muted-foreground hover:text-ink">依据 · {draft.assumptions.length}</summary>
                <ul className="mt-2 list-disc space-y-1 pl-5 text-muted-foreground">{draft.assumptions.map((a, i) => <li key={i}>{a}</li>)}</ul>
              </details>
            )}
          </div>

          {days.map((date) => (
            <section key={date} aria-label={`预览 ${date}`}>
              <h3 className="mb-1 flex items-baseline gap-2 text-sm">
                <span className="font-bold">{date.slice(5).replace("-", "/")} 周{["日", "一", "二", "三", "四", "五", "六"][parseLocalDate(date).getDay()]}</span>
                <span className="tabular-nums text-muted-foreground">{draft.actions.filter((a) => a.date === date).reduce((n, a) => n + a.minutes, 0)}′</span>
              </h3>
              <ul>
                {draft.actions.map((action, index) =>
                  action.date !== date ? null : (
                    <li key={index} className="group -mx-3 rounded-xl px-3 py-2 hover:bg-white/70 focus-within:bg-white">
                      <div className="flex items-center gap-2">
                        <input aria-label={`行动 ${index + 1} 标题`} value={action.title}
                          onChange={(e) => edit(index, { title: e.target.value })}
                          className="min-w-0 flex-1 rounded border border-transparent bg-transparent px-1 py-1 font-semibold hover:border-ink/15 focus:border-ink focus:outline-none" />
                        <input aria-label={`行动 ${index + 1} 日期`} type="date" value={action.date}
                          onChange={(e) => { if (e.target.value) edit(index, { date: e.target.value }); }}
                          className="rounded border border-transparent bg-transparent px-1 py-1 text-xs text-muted-foreground hover:border-ink/15 focus:border-ink focus:outline-none" />
                        <input aria-label={`行动 ${index + 1} 分钟`} type="number" min={1}
                          max={draft.settings.taskMinutes ?? draft.settings.dailyMinutes} value={action.minutes}
                          onChange={(e) => edit(index, { minutes: Number(e.target.value) })}
                          className="w-12 rounded border border-transparent bg-transparent px-1 py-1 text-right text-xs tabular-nums text-muted-foreground hover:border-ink/15 focus:border-ink focus:outline-none" />
                        <span className="text-xs text-muted-foreground">′</span>
                      </div>
                      <div className="hidden space-y-1 pl-1 group-hover:block group-focus-within:block">
                        <textarea aria-label={`行动 ${index + 1} 说明`} value={action.description} rows={2}
                          onChange={(e) => edit(index, { description: e.target.value })}
                          className="w-full resize-none rounded border border-transparent bg-transparent p-1 text-sm text-muted-foreground hover:border-ink/15 focus:border-ink focus:outline-none" />
                        {action.acceptance !== undefined && (
                          <div className="flex items-start gap-1">
                            <Check size={14} className="mt-1.5 shrink-0 text-paddle" aria-hidden="true" />
                            <textarea aria-label={`行动 ${index + 1} 完成标准`} value={action.acceptance} rows={1}
                              onChange={(e) => edit(index, { acceptance: e.target.value })}
                              className="w-full resize-none rounded border border-transparent bg-transparent p-1 text-sm hover:border-ink/15 focus:border-ink focus:outline-none" />
                          </div>
                        )}
                        <p className="px-1 text-xs text-muted-foreground">
                          {!!action.dependsOn?.length && <>🔒 {action.dependsOn.map((id) => draft.actions.find((a) => a.actionId === id)?.title).join("、")} · </>}
                          {action.sourceKey
                            ? decomposition?.sources.find((s) => s.key === action.sourceKey)?.path.join(" → ")
                            : plan.phases.flatMap((p) => p.steps).find((s) => s.id === action.stepId)?.title}
                        </p>
                      </div>
                    </li>
                  ),
                )}
              </ul>
            </section>
          ))}

          {validationError && <p role="alert" className="text-sm font-medium text-paddle-dark">{validationError}</p>}

          <div className="flex flex-wrap items-center gap-3">
            <Button variant="paddle" size="lg"
              disabled={!!validationError || loading || !draft.actions.length}
              onClick={() => {
                try {
                  apply(plan.id, draft);
                  toast.success("已排进日程");
                  router.push("/plan");
                } catch (e) {
                  setError((e as Error).message);
                }
              }}>
              <Check /> 就这么排
            </Button>
            <Button variant="ghost" size="lg" onClick={() => void generate()} disabled={loading}>
              {loading ? <Loader2 className="animate-spin" /> : <RotateCcw />} 换一版
            </Button>
            <Button variant="ghost" size="lg" onClick={() => setDraft(null)}>取消</Button>
          </div>
        </div>
      )}
    </section>
  );
}
