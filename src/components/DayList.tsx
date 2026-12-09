"use client";
import { useState } from "react";
import Link from "next/link";
import { CopyTaskPrompt } from "./CopyTaskPrompt";
import { Loader2, Play, X } from "lucide-react";
import { coachRemark } from "@/lib/coach-remark";
import { useStore } from "@/lib/store";
import { useFocusSession } from "@/lib/focus-session";
import { dayItems, findPath, isHabit, isStale, streak, taskTitle } from "@/lib/days";
import { describeRule, habitProgress } from "@/lib/scheduler";
import { localDate, type ScheduledTask } from "@/lib/goal-data";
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
  const setDone = useStore((s) => s.setTaskDone), remove = useStore((s) => s.unscheduleTask),
    discard = useStore((s) => s.discardTasks), renew = useStore((s) => s.renewTasks), setSkipped = useStore((s) => s.setTaskSkipped);
  const session = useFocusSession((s) => s.session);
  const paddle = usePaddle();
  const [showStale, setShowStale] = useState(false);
  const items = dayItems(tasks, date);
  if (!items.length) return null;
  const today = localDate(new Date());
  const editable = !readOnly && date >= today;
  const stale = items.filter((t) => isStale(t, date));
  const fresh = items.filter((t) => !isStale(t, date));

  function check(t: ScheduledTask, done: boolean) {
    const finishing = done && items.every((x) => x.id === t.id || x.done || x.skipped || isStale(x, date));
    setDone(t.id, done);
    const title = taskTitle(t, plans);
    const about = { planId: t.planId, done: `「${title}」✓ ` };
    if (done) {
      if (finishing) {
        const days = streak(useStore.getState().tasks, today);
        paddle.play("stamp", days > 1 ? `连续第 ${days} 天。板子失业中。` : "今天这一张，划完了。", about);
      } else paddle.play("stamp", undefined, about);
    } else coachRemark(t.planId, `已撤销「${title}」的完成，任务回到清单。`);
  }

  function unschedule(id: string, title: string) {
    const task = remove(id);
    if (!task) return;
    coachRemark(task.planId, `已取消安排「${title}」。`, {
      action: { label: "撤销", run: () => {
        useStore.getState().restoreTask(task);
        const restored = useStore.getState().tasks.some(item => item.id === task.id);
        coachRemark(task.planId, restored ? `已把「${title}」排回清单。` : `清单已变更，暂时恢复不了「${title}」。`);
      } },
    });
  }

  const row = (t: ScheduledTask) => {
    const plan = plans.find((p) => p.id === t.planId);
    const where = plan ? findPath(plan, t.stepId) : undefined;
    const step = where?.path.at(-1);
    const title = t.title || step?.title || "未命名";
    const rule = t.seriesId ? step?.recurrence : undefined;
    const progress = rule ? habitProgress(rule, tasks, t.seriesId!) : null;
    const activeFocus = session?.taskId === t.id;
    const preparing = preparingTaskId === t.id;
    const parent = where?.path.slice(0, -1).at(-1)?.title;
    return (
      <li key={t.id} className={`group relative -mx-3 flex items-start gap-3 rounded-xl px-3 py-2 hover:bg-white/70 ${activeFocus ? "bg-paddle-soft/60" : ""}`}>
        {activeFocus && <span aria-label="正在启动这项" className="absolute -left-1 top-2.5 bottom-2.5 w-1 rounded-full bg-paddle" />}
        {readOnly ? <span aria-hidden className="mt-1 h-4 w-4 shrink-0 text-center text-xs tabular-nums text-muted-foreground">{(t.order ?? 0) + 1}</span> :
        <input type="checkbox" aria-label={`完成 ${title}`} checked={t.done} disabled={!editable || t.skipped}
          onChange={e => check(t, e.currentTarget.checked)} className="mt-1 h-4 w-4 shrink-0 cursor-pointer rounded accent-[#D7282F]" />}
        <div className="min-w-0 flex-1">
          <p className={`flex flex-wrap items-center gap-x-2 ${t.done || t.skipped ? "text-muted-foreground line-through" : "font-medium"}`}>
            <span>{title}</span>
            {step && <TaskMarks type={step.type} recurring={Boolean(t.seriesId || isHabit(step))} difficulty={step.difficulty} language={language} />}
            {progress && rule && (
              <span className="text-xs font-semibold tabular-nums text-muted-foreground no-underline" title="已做 / 要做满">
                {progress.done}/{progress.target} · {describeRule(rule).split(" · ")[0]}
              </span>
            )}
            {t.startedAt && !t.done && !t.skipped && (
              <span className="rounded bg-paddle-soft px-1.5 py-0.5 text-[11px] font-bold text-paddle no-underline">已开始</span>
            )}
            {t.carriedFrom && !t.done && <span className="rounded border border-ink/15 px-1 text-[11px] font-semibold text-muted-foreground no-underline">昨天的</span>}
            {t.skipped && <span className="text-xs">跳过了，会补上</span>}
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
            title="做 5 分钟最小启动动作"
          >
            {preparing ? <Loader2 size={12} className="animate-spin" aria-hidden /> : <Play size={11} aria-hidden className="fill-current" />}
            <span>{activeFocus ? "回到启动" : preparing ? "准备中…" : "5 分钟启动"}</span>
          </button>
        )}
        <CopyTaskPrompt compact plan={plan} stepId={t.stepId} title={title} description={t.description} acceptance={t.acceptance} />
        {editable && !t.done && (t.seriesId ? (
          <button onClick={() => {
            setSkipped(t.id, !t.skipped);
            coachRemark(t.planId, t.skipped ? `「${title}」这次练习已恢复。` : `「${title}」这次先跳过，之后会补上。`);
          }} title={t.skipped ? "恢复这次练习" : "这次跳过，补在最后"} className="shrink-0 p-1 text-xs text-muted-foreground hover:text-ink">
            {t.skipped ? "撤销跳过" : "跳过"}
          </button>
        ) : (
          !t.skipped && <button onClick={() => unschedule(t.id, title)} aria-label={`取消安排 ${title}`} title="取消安排" className="p-1 text-muted-foreground sm:opacity-0 group-hover:opacity-100 focus:opacity-100 hover:text-paddle"><X size={14} /></button>
        ))}
      </li>
    );
  };

  return (
    <div className="relative">
      {paddle.overlay}
      <ol aria-label={`${date} 的清单`}>{fresh.map(row)}</ol>
      {stale.length > 0 && editable && (
        <div className="mt-2 text-sm text-muted-foreground">
          <button onClick={() => setShowStale((v) => !v)} className="hover:text-ink">还有 {stale.length} 项拖了好几天，还要做吗？</button>
          <button onClick={() => renew(stale.map((t) => t.id), date)} className="ml-3 font-semibold text-ink hover:underline">留着</button>
          <button onClick={() => discard(stale.map((t) => t.id))} className="ml-3 font-semibold text-paddle hover:underline">清掉</button>
          {showStale && <ol className="mt-1">{stale.map(row)}</ol>}
        </div>
      )}
    </div>
  );
}
