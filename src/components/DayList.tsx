"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { CopyTaskPrompt } from "./CopyTaskPrompt";
import { Loader2, Play, X } from "lucide-react";
import { coachRemark } from "@/lib/coach-remark";
import { useMutationReveal } from "@/lib/mutation-hook";
import { useStore } from "@/lib/store";
import { useFocusSession } from "@/lib/focus-session";
import { dayItems, findPath, isHabit, isStale, streak, taskTitle } from "@/lib/days";
import { describeRule, habitProgress } from "@/lib/scheduler";
import { localDate, type ScheduledTask } from "@/lib/goal-data";
import { getCopy } from "@/lib/i18n";
import { usePaddle } from "./Paddle";
import { TaskMarks } from "@/features/goals/components/TaskMarks";

/**
 * A day's list (aggregated across every goal), in order. Check = done (stamp);
 * the last one stamps the whole day. Each open item can launch a 5-minute kickoff directly.
 */
export function DayList({
  date,
  readOnly,
  onStartFocus,
  preparingTaskId,
}: {
  date: string;
  readOnly?: boolean;
  onStartFocus?: (task: ScheduledTask) => void;
  preparingTaskId?: string | null;
}) {
  const tasks = useStore((s) => s.tasks), plans = useStore((s) => s.plans);
  const language = useStore((s) => s.language);
  const copy = getCopy(language);
  const c = copy.dayList;
  const setDone = useStore((s) => s.setTaskDone), remove = useStore((s) => s.unscheduleTask),
    discard = useStore((s) => s.discardTasks), renew = useStore((s) => s.renewTasks), setSkipped = useStore((s) => s.setTaskSkipped);
  const session = useFocusSession((s) => s.session);
  const reveal = useMutationReveal((s) => s.reveal);
  const clearReveal = useMutationReveal((s) => s.clearReveal);
  const paddle = usePaddle();
  const [showStale, setShowStale] = useState(false);
  const items = dayItems(tasks, date);

  useEffect(() => {
    if (!reveal?.taskId || !items.some((t) => t.id === reveal.taskId)) return;
    const raf = requestAnimationFrame(() => {
      document.querySelector(`[data-task-id="${CSS.escape(reveal.taskId!)}"]`)?.scrollIntoView({ behavior: "smooth", block: "center" });
    });
    const timer = window.setTimeout(() => clearReveal(reveal.id), 2400);
    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(timer);
    };
  }, [reveal, items, clearReveal]);

  if (!items.length) return null;
  const today = localDate(new Date());
  const editable = !readOnly && date >= today;
  const stale = items.filter((t) => isStale(t, date));
  const fresh = items.filter((t) => !isStale(t, date));

  function check(t: ScheduledTask, done: boolean) {
    const finishing = done && items.every((x) => x.id === t.id || x.done || x.skipped || isStale(x, date));
    setDone(t.id, done);
    const title = taskTitle(t, plans, language);
    const about = { planId: t.planId, done: language === "en" ? `“${title}” ✓ ` : `「${title}」✓ ` };
    if (done) {
      if (finishing) {
        const days = streak(useStore.getState().tasks, today);
        paddle.play("stamp", days > 1 ? c.finishingStreak(days) : c.finishingDay, about);
      } else paddle.play("stamp", undefined, about);
    } else coachRemark(t.planId, c.uncheckedRemark(title));
  }

  function unschedule(id: string, title: string) {
    const task = remove(id);
    if (!task) return;
    coachRemark(task.planId, c.unscheduledRemark(title), {
      action: { label: copy.common.undo, run: () => {
        useStore.getState().restoreTask(task);
        const restored = useStore.getState().tasks.some(item => item.id === task.id);
        const currentCopy = getCopy(useStore.getState().language).dayList;
        coachRemark(task.planId, restored ? currentCopy.restoredRemark(title) : currentCopy.restoreFailedRemark(title));
      } },
    });
  }

  const row = (t: ScheduledTask) => {
    const plan = plans.find((p) => p.id === t.planId);
    const where = plan ? findPath(plan, t.stepId) : undefined;
    const step = where?.path.at(-1);
    const title = t.title || step?.title || copy.common.unnamed;
    const rule = t.seriesId ? step?.recurrence : undefined;
    const progress = rule ? habitProgress(rule, tasks, t.seriesId!) : null;
    const activeFocus = session?.taskId === t.id;
    const preparing = preparingTaskId === t.id;
    const parent = where?.path.slice(0, -1).at(-1)?.title;
    const revealed = Boolean(reveal?.taskId === t.id);
    return (
      <li key={t.id} data-task-id={t.id} data-reveal={revealed ? "" : undefined} className={`group relative -mx-3 flex items-start gap-3 rounded-xl px-3 py-2 hover:bg-white/70 ${activeFocus ? "bg-paddle-soft/60" : ""}`}>
        {activeFocus && <span aria-label={c.activeFocusAria} className="absolute -left-1 top-2.5 bottom-2.5 w-1 rounded-full bg-paddle" />}
        {readOnly ? <span aria-hidden className="mt-1 h-4 w-4 shrink-0 text-center text-xs tabular-nums text-muted-foreground">{(t.order ?? 0) + 1}</span> :
        <input type="checkbox" aria-label={c.completeAria(title)} checked={t.done} disabled={!editable || t.skipped}
          onChange={e => check(t, e.currentTarget.checked)} className="mt-1 h-4 w-4 shrink-0 cursor-pointer rounded accent-[#D7282F]" />}
        <div className="min-w-0 flex-1">
          <p className={`flex flex-wrap items-center gap-x-2 ${t.done || t.skipped ? "text-muted-foreground line-through" : "font-medium"}`}>
            <span>{title}</span>
            {step && <TaskMarks type={step.type} recurring={Boolean(t.seriesId || isHabit(step))} difficulty={step.difficulty} language={language} />}
            {progress && rule && (
              <span className="text-xs font-semibold tabular-nums text-muted-foreground no-underline" title={c.habitRatioTitle}>
                {progress.done}/{progress.target} · {describeRule(rule, language).split(" · ")[0]}
              </span>
            )}
            {t.startedAt && !t.done && !t.skipped && (
              <span className="rounded bg-paddle-soft px-1.5 py-0.5 text-[11px] font-bold text-paddle no-underline">{c.startedBadge}</span>
            )}
            {t.carriedFrom && !t.done && <span className="rounded border border-ink/15 px-1 text-[11px] font-semibold text-muted-foreground no-underline">{c.carriedBadge}</span>}
            {t.skipped && <span className="text-xs">{c.skippedBadge}</span>}
          </p>
          {(plan || parent) && (
            <p className="text-xs text-muted-foreground">
              {plan && (
                <Link href={`/?goal=${encodeURIComponent(plan.id)}`} className="hover:text-ink hover:underline">
                  {plan.goal}
                </Link>
              )}
              {plan && parent && " › "}
              {parent}
            </p>
          )}
          {!t.done && (t.acceptance || t.description) && (
            <div className="mt-0.5 hidden text-xs leading-relaxed text-muted-foreground group-hover:block group-focus-within:block">
              {t.acceptance && <p className="font-medium text-ink/70">✓ {t.acceptance}</p>}
              {t.description && <p className="whitespace-pre-wrap">{t.description}</p>}
            </div>
          )}
        </div>
        {editable && !t.done && !t.skipped && !t.startedAt && onStartFocus && (
          <button
            type="button"
            disabled={Boolean(preparingTaskId && !preparing)}
            onClick={() => onStartFocus(t)}
            className="today-kickoff-btn shrink-0"
            title={c.kickoffBtnTitle}
          >
            {preparing ? <Loader2 size={12} className="animate-spin" aria-hidden /> : <Play size={11} aria-hidden className="fill-current" />}
            <span>{activeFocus ? c.kickoffResume : preparing ? c.kickoffPreparing : c.kickoffStart}</span>
          </button>
        )}
        <CopyTaskPrompt compact plan={plan} stepId={t.stepId} title={title} description={t.description} acceptance={t.acceptance} />
        {editable && !t.done && (t.seriesId ? (
          <button onClick={() => {
            setSkipped(t.id, !t.skipped);
            coachRemark(t.planId, t.skipped ? c.skipRestoredRemark(title) : c.skippedRemark(title));
          }} title={t.skipped ? c.skipRestoreTitle : c.skipTitle} className="shrink-0 p-1 text-xs text-muted-foreground hover:text-ink">
            {t.skipped ? c.skipUndo : copy.common.skip}
          </button>
        ) : (
          !t.skipped && <button onClick={() => unschedule(t.id, title)} aria-label={c.unscheduleAria(title)} title={c.unscheduleTitle} className="p-1 text-muted-foreground sm:opacity-0 group-hover:opacity-100 focus:opacity-100 hover:text-paddle"><X size={14} /></button>
        ))}
      </li>
    );
  };

  return (
    <div className="relative">
      {paddle.overlay}
      <ol aria-label={c.listAria(date)}>{fresh.map(row)}</ol>
      {stale.length > 0 && editable && (
        <div className="mt-2 text-sm text-muted-foreground">
          <button onClick={() => setShowStale((v) => !v)} className="hover:text-ink">{c.stalePrompt(stale.length)}</button>
          <button onClick={() => renew(stale.map((t) => t.id), date)} className="ml-3 font-semibold text-ink hover:underline">{c.staleKeep}</button>
          <button onClick={() => discard(stale.map((t) => t.id))} className="ml-3 font-semibold text-paddle hover:underline">{c.staleDiscard}</button>
          {showStale && <ol className="mt-1">{stale.map(row)}</ol>}
        </div>
      )}
    </div>
  );
}
