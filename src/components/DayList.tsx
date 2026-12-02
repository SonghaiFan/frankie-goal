"use client";
import { useState } from "react";
import { CopyTaskPrompt } from "./CopyTaskPrompt";
import { Repeat, X } from "lucide-react";
import { useStore } from "@/lib/store";
import { dayItems, findPath, isStale, streak } from "@/lib/days";
import { describeRule, findStep, habitProgress } from "@/lib/scheduler";
import { localDate, type ScheduledTask } from "@/lib/goal-data";
import { usePaddle } from "./Paddle";
import { nextAction } from "@/lib/next-action";

/**
 * One goal's list for one day, in order. Check = done (stamp); the last one stamps the whole day.
 * Leftovers say so in a small tag; leftovers older than a few days fold into one line you can keep or clear.
 */
export function DayList({ date, planId, onAllDone, readOnly }: { date: string; planId?: string; onAllDone?: () => void; readOnly?: boolean }) {
  const tasks = useStore((s) => s.tasks), plans = useStore((s) => s.plans);
  const toggle = useStore((s) => s.toggleTask), remove = useStore((s) => s.unscheduleTask),
    discard = useStore((s) => s.discardTasks), renew = useStore((s) => s.renewTasks), skip = useStore((s) => s.skipTask);
  const paddle = usePaddle();
  const [showStale, setShowStale] = useState(false);
  const items = dayItems(tasks, date, planId);
  if (!items.length) return null;
  const today = localDate(new Date());
  const editable = !readOnly && date >= today;
  // The item the big "今天先做这一件" points at, so the two read as one thing.
  const focus = date === today ? nextAction(tasks, today)?.id : undefined;
  const stale = items.filter((t) => isStale(t, date));
  const fresh = items.filter((t) => !isStale(t, date));

  function check(t: ScheduledTask) {
    const finishing = !t.done && items.every((x) => x.id === t.id || x.done || x.skipped || isStale(x, date));
    toggle(t.id);
    if (!t.done) {
      if (finishing) {
        const days = streak([...tasks.map((x) => (x.id === t.id ? { ...x, done: true } : x))], today);
        paddle.play("stamp", days > 1 ? `连续第 ${days} 天。板子失业中。` : "今天这一张，划完了。");
        onAllDone?.();
      } else paddle.play("stamp");
    }
  }

  const row = (t: ScheduledTask) => {
    const plan = plans.find((p) => p.id === t.planId);
    const step = findStep(plans, t.planId, t.stepId)?.step;
    const title = t.title || step?.title || "未命名";
    const rule = t.seriesId ? step?.recurrence : undefined;
    const progress = rule ? habitProgress(rule, tasks, t.seriesId!) : null;
    return (
      <li key={t.id} className={`group relative -mx-3 flex items-start gap-3 rounded-xl px-3 py-2 hover:bg-white/70 ${t.id === focus ? "bg-paddle-soft/60" : ""}`}>
        {t.id === focus && <span aria-label="现在做这一件" className="absolute -left-1 top-2.5 bottom-2.5 w-1 rounded-full bg-paddle" />}
        {readOnly ? <span aria-hidden className="mt-1 h-4 w-4 shrink-0 text-center text-xs tabular-nums text-muted-foreground">{(t.order ?? 0) + 1}</span> :
        <input type="checkbox" aria-label={`完成 ${title}`} checked={t.done} disabled={!editable || t.skipped}
          onChange={() => check(t)} className="mt-1 h-4 w-4 shrink-0 cursor-pointer rounded accent-[#D7282F]" />}
        <div className="min-w-0 flex-1">
          <p className={`flex flex-wrap items-center gap-x-2 ${t.done || t.skipped ? "text-muted-foreground line-through" : "font-medium"}`}>
            {t.seriesId && <Repeat size={13} className="shrink-0 text-paddle" aria-label="习惯" />}
            <span>{title}</span>
            {progress && rule && (
              <span className="text-xs font-semibold tabular-nums text-muted-foreground no-underline" title="已做 / 要做满">
                {progress.done}/{progress.target} · {describeRule(rule).split(" · ")[0]}
              </span>
            )}
            {t.carriedFrom && !t.done && <span className="rounded border border-ink/15 px-1 text-[11px] font-semibold text-muted-foreground no-underline">昨天的</span>}
            {t.skipped && <span className="text-xs">跳过了，会补上</span>}
          </p>
          {(() => {
            // Where this item sits in its goal's tree: goal (when lists are mixed) › the checkpoint it belongs to.
            const where = plan ? findPath(plan, t.stepId) : undefined;
            const parents = where?.path.slice(0, -1).map((x) => x.title) ?? [];
            const trail = [...(!planId && plan ? [plan.goal] : []), ...parents.slice(-1)];
            return trail.length ? <p className="text-xs text-muted-foreground">{trail.join(" › ")}</p> : null;
          })()}
          {!t.done && (t.acceptance || t.description) && (
            <div className="mt-0.5 hidden text-xs leading-relaxed text-muted-foreground group-hover:block group-focus-within:block">
              {t.acceptance && <p className="font-medium text-ink/70">✓ {t.acceptance}</p>}
              {t.description && <p className="whitespace-pre-wrap">{t.description}</p>}
            </div>
          )}
        </div>
        <CopyTaskPrompt compact plan={plan} stepId={t.stepId} title={title} description={t.description} acceptance={t.acceptance} />
        {editable && !t.done && !t.skipped && (t.seriesId ? (
          <button onClick={() => skip(t.id)} title="这次跳过，补在最后" className="p-1 text-xs text-muted-foreground opacity-0 group-hover:opacity-100 focus:opacity-100 hover:text-ink">跳过</button>
        ) : (
          <button onClick={() => remove(t.id)} aria-label={`删掉 ${title}`} title="删掉" className="p-1 text-muted-foreground opacity-0 group-hover:opacity-100 focus:opacity-100 hover:text-paddle"><X size={14} /></button>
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
