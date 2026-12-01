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
import { CalendarRange, Check, Loader2, Repeat, RotateCcw } from "lucide-react";
import { defaultSettings, describeSettings } from "@/lib/defaults";
import { minutesFromText, parseFrequency, stepKind } from "@/lib/scheduler";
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
/**
 * Goal → plan with as few decisions as possible: settings are inferred (see lib/defaults),
 * shown as one sentence, and only opened on request. Right after an AI breakdown the preview
 * starts by itself; confirming is the only required step. Habits are scheduled from their
 * wording on the same click.
 */
export function DailyPlanBuilder({ plan, autoStart = false, onAutoStarted }: { plan: PlanResponse; autoStart?: boolean; onAutoStarted?: () => void }) {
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
    apply = useStore((s) => s.applyDailyPlan),
    setStepKind = useStore((s) => s.setStepKind);
  const [settings, setSettings] = useState<DailySettings>(
      () => {
        const fresh = defaultSettings(plan, useStore.getState().plans);
        const p = plan.planning;
        if (!p) return fresh;
        // Keep the user's own budget; move a window that already ended to start today.
        const stale = p.endDate < fresh.startDate;
        return { ...p, mode: p.mode ?? "rolling", taskMinutes: p.taskMinutes ?? Math.min(30, p.dailyMinutes),
          ...(stale ? { startDate: fresh.startDate, endDate: fresh.endDate } : {}) };
      },
    ),
    [adjusting, setAdjusting] = useState(false),
    [draft, setDraft] = useState<DailyDraft | null>(null),
    [loading, setLoading] = useState(false),
    [error, setError] = useState("");
  const decomposition = useMemo(() => {
    try { return resolveDecomposition(plan, plans); } catch { return null; }
  }, [plan, plans]);
  const existing = tasks.filter((t) => t.planId === plan.id),
    completed = existing.filter((t) => t.done),
    remaining = remainingStepIds(plan, tasks);
  // Habit steps without a rule yet, and the rule their wording implies (null = the user must pick).
  const pendingHabits = plan.phases.flatMap((phase) => phase.steps
    .filter((st) => stepKind(st, phase) === "habit" && !st.recurrence)
    .map((st) => ({ step: st, rule: parseFrequency([phase.frequency, st.title, st.description].filter(Boolean).join(" "), minutesFromText(st.estimatedDuration), settings.startDate, settings.endDate) })));
  const autoHabits = pendingHabits.filter((h) => h.rule);
  function scheduleHabits() {
    for (const h of autoHabits) {
      try { setStepKind(plan.id, h.step.id, { kind: "habit", recurrence: h.rule! }); } catch { /* left for the step's own control */ }
    }
  }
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
  const started = useRef(false);
  const preview = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!autoStart || started.current) return;
    started.current = true;
    onAutoStarted?.();
    if (remaining.length && !existing.length) void generate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoStart]);
  useEffect(() => {
    if (draft && started.current) preview.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [draft]);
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

      {(remaining.length > 0 || draft) && (
        <p className="max-w-2xl text-muted-foreground">
          把 <strong className="text-ink">{remaining.length}</strong> 个行动拆成每天做得完的小事：
          <span className="text-ink">{describeSettings(settings)}</span>。{" "}
          {!adjusting && (
            <button type="button" onClick={() => setAdjusting(true)} disabled={loading}
              className="font-semibold text-ink underline decoration-dotted underline-offset-4 hover:text-paddle">调整</button>
          )}
        </p>
      )}

      {(remaining.length > 0 || draft) && adjusting && <fieldset disabled={loading} className="max-w-3xl space-y-4 text-lg leading-[2.4] text-muted-foreground">
        <p>
          从{" "}
          <input aria-label="开始日期" type="date" value={settings.startDate}
            onChange={(e) => change({ startDate: e.target.value })} className={field} />
          {" "}到{" "}
          <input aria-label="结束日期" type="date" value={settings.endDate}
            onChange={(e) => change({ endDate: e.target.value })} className={field} />
          ，
          <select aria-label="排不下时怎么办" value={settings.mode ?? "rolling"}
            onChange={(e) => change({ mode: e.target.value as "rolling" | "strict" })}
            className={`${field} cursor-pointer pr-1`}>
            <option value="rolling">先排得下的，剩下的以后再排</option>
            <option value="strict">这段时间内必须全部做完</option>
          </select>
          。
        </p>
        <p>
          每天最多花{" "}
          <input aria-label="每天最多分钟" type="number" min={5} max={480} step={5} value={settings.dailyMinutes}
            onChange={(e) => change({ dailyMinutes: Number(e.target.value), taskMinutes: Math.min(settings.taskMinutes ?? 30, Math.max(5, Number(e.target.value))) })}
            className={`${field} w-16 text-center`} />
          {" "}分钟，每个小行动不超过{" "}
          <input aria-label="每个小行动最长分钟" type="number" min={5} max={settings.dailyMinutes} step={5} value={settings.taskMinutes ?? 30}
            onChange={(e) => change({ taskMinutes: Number(e.target.value) })}
            className={`${field} w-14 text-center`} />
          {" "}分钟。
        </p>
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="有空的日子">
          <span className="mr-1">有空的日子</span>
          {WEEKDAYS.map((day) => {
            const on = settings.weekdays.includes(day.value);
            return (
              <label key={day.value}
                className={`grid h-9 w-9 cursor-pointer place-items-center rounded-full text-sm font-semibold transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-paddle/50 ${on ? "bg-ink text-paper" : "text-muted-foreground ring-1 ring-ink/15 hover:bg-ink/5"}`}>
                <input aria-label={`星期${day.label}有空`} type="checkbox" className="sr-only" checked={on}
                  onChange={(e) => change({ weekdays: e.target.checked ? [...settings.weekdays, day.value] : settings.weekdays.filter((d) => d !== day.value) })} />
                {day.label}
              </label>
            );
          })}
        </div>

        <details className="group/ctx text-sm leading-normal">
          <summary className="inline-flex cursor-pointer list-none items-center gap-1 rounded font-semibold hover:text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-paddle/50">
            <span className="group-open/ctx:hidden">＋</span><span className="hidden group-open/ctx:inline">－</span>
            告诉 AI 你现在的情况（可选，拆得更准）
          </summary>
          <div className="mt-3 grid gap-4 sm:grid-cols-2">
            <label className="space-y-1">
              <span className="text-xs">现在的情况</span>
              <textarea aria-label="现在的情况" maxLength={2000} rows={2} value={settings.currentSituation || ""}
                onChange={(e) => change({ currentSituation: e.target.value })} placeholder="还没测过水平，每天能专注半小时"
                className="block w-full resize-none border-0 border-b border-ink/15 bg-transparent py-2 text-sm text-ink placeholder:text-ink/30 focus:border-ink focus:outline-none focus:ring-0" />
            </label>
            <label className="space-y-1">
              <span className="text-xs">怎样算有进步</span>
              <textarea aria-label="怎样算有进步" maxLength={2000} rows={2} value={settings.successCriteria || ""}
                onChange={(e) => change({ successCriteria: e.target.value })} placeholder="完成一次诊断，找出两个薄弱点"
                className="block w-full resize-none border-0 border-b border-ink/15 bg-transparent py-2 text-sm text-ink placeholder:text-ink/30 focus:border-ink focus:outline-none focus:ring-0" />
            </label>
          </div>
        </details>
      </fieldset>}

      {!draft && (
        <div className="flex flex-wrap items-center gap-3">
          {remaining.length > 0 && <Button variant="paddle" size="lg" onClick={() => void generate()} disabled={loading}>
            {loading ? <Loader2 className="animate-spin" /> : <CalendarRange />}
            {loading ? "正在拆解和排期…" : "生成预览"}
          </Button>}
          {remaining.length > 0 && existing.length > 0 && !loading && (
            <span className="text-sm text-muted-foreground">会替换还没做的日程，做完的保留</span>
          )}
          {!remaining.length && autoHabits.length > 0 && (
            <Button variant="paddle" size="lg" onClick={() => { scheduleHabits(); toast.success(`${autoHabits.length} 个习惯已排进日历`); }}>
              <Repeat /> 把 {autoHabits.length} 个习惯排进日历
            </Button>
          )}
          {!remaining.length && plan.phases.some((p) => p.steps.length) && (
            <span className="text-sm text-muted-foreground">单次行动都排好了 ✓</span>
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
        <div ref={preview} className="space-y-8 scroll-mt-24">
          <div className="max-w-3xl space-y-2">
            <p className="text-sm tabular-nums text-muted-foreground">
              <strong className="text-ink">{draft.actions.length}</strong> 个行动 · <strong className="text-ink">{days.length}</strong> 天 · <strong className="text-ink">{planned}</strong>/{draft.capacityMinutes} 分钟
              {autoHabits.length > 0 && <> · 另有 <strong className="text-ink">{autoHabits.length}</strong> 个习惯按频率排入</>}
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
                  scheduleHabits();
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
