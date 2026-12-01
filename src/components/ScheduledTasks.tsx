"use client";
import Link from "next/link";
import { Diamond, Repeat, X } from "lucide-react";
import { useStore } from "@/lib/store";
import { taskMinutes } from "@/lib/daily-plan";
import { localDate, parseLocalDate } from "@/lib/goal-data";
import { findStep, habitProgress, milestoneConflicts } from "@/lib/scheduler";

const WEEK = ["日", "一", "二", "三", "四", "五", "六"];

/** The schedule as a reading list: day headings, then rows. Checkbox = done, × on hover = unschedule. */
export function ScheduledTasks({ date }: { date?: string }) {
  const tasks = useStore((s) => s.tasks),
    plans = useStore((s) => s.plans),
    toggle = useStore((s) => s.toggleTask),
    remove = useStore((s) => s.unscheduleTask),
    skip = useStore((s) => s.skipTask);
  const visible = tasks
    .filter((t) => !date || t.date === date)
    .sort((a, b) => a.date.localeCompare(b.date));
  if (!visible.length) return null;
  const days = [...new Set(visible.map((t) => t.date))];
  const today = localDate(new Date());
  const doneCount = visible.filter((t) => t.done).length;
  const late = new Set(milestoneConflicts(tasks, plans).flatMap((c) => [c.taskId, c.milestoneId]));
  const daysBetween = (a: string, b: string) => Math.round((parseLocalDate(b).getTime() - parseLocalDate(a).getTime()) / 86400000);
  return (
    <section aria-label="目标日程" className="space-y-10">
      <div className="flex items-baseline gap-3">
        <h2 className="text-xl font-bold tracking-tight">日程</h2>
        <span className="text-sm tabular-nums text-muted-foreground">{doneCount}/{visible.length}</span>
        <span aria-hidden="true" className="h-1 flex-1 max-w-40 overflow-hidden rounded-full bg-ink/10">
          <span className="block h-full rounded-full bg-paddle transition-all" style={{ width: `${(doneCount / visible.length) * 100}%` }} />
        </span>
      </div>
      {days.map((day) => {
        const daily = visible.filter((t) => t.date === day),
          total = daily.reduce((n, t) => n + taskMinutes(t, plans).minutes, 0),
          past = day < today,
          isToday = day === today;
        return (
          <section key={day} aria-label={`日程 ${day}`} className={past && daily.every((t) => t.done) ? "opacity-50" : ""}>
            <h3 className="mb-2 flex items-baseline gap-2 text-sm">
              <span className={`font-bold ${isToday ? "text-paddle" : ""}`}>{isToday ? "今天" : `${day.slice(5).replace("-", "/")} 周${WEEK[parseLocalDate(day).getDay()]}`}</span>
              <span className="tabular-nums text-muted-foreground">{total}′{daily.some((t) => taskMinutes(t, plans).estimated) ? "≈" : ""}</span>
            </h3>
            <ul>
              {daily.map((task) => {
                const plan = plans.find((p) => p.id === task.planId),
                  step = plan?.phases.flatMap((p) => p.steps).find((s) => s.id === task.stepId),
                  title = task.title || step?.title || "未命名行动",
                  rule = task.seriesId ? findStep(plans, task.planId, task.stepId)?.step.recurrence : undefined,
                  progress = rule ? habitProgress(rule, tasks, task.seriesId!) : null,
                  slipped = task.originalDate && !task.done ? daysBetween(task.originalDate, task.date) : 0,
                  blockedBy = task.dependsOn?.map((id) => tasks.find((t) => t.id === id)).filter((t) => t && !t.done) ?? [];
                return (
                  <li key={task.id} className="group -mx-3 flex items-start gap-3 rounded-xl px-3 py-2.5 hover:bg-white/70">
                    <input
                      disabled={task.skipped}
                      aria-label={`完成 ${title}`}
                      type="checkbox"
                      checked={task.done}
                      onChange={() => toggle(task.id)}
                      className="mt-1 h-4 w-4 shrink-0 cursor-pointer rounded accent-[#D7282F]"
                    />
                    <div className="min-w-0 flex-1">
                      <p className={`flex items-center gap-1.5 ${task.done || task.skipped ? "text-muted-foreground line-through" : "font-medium"} ${late.has(task.id) ? "text-paddle" : ""}`}>
                        {task.kind === "occurrence" && <Repeat size={13} className="shrink-0 text-paddle" aria-label="习惯" />}
                        {task.kind === "milestone" && <Diamond size={12} className="shrink-0 text-paddle" aria-label="节点" />}
                        {title}
                        {progress && <span className="text-xs font-semibold tabular-nums text-muted-foreground no-underline" title="已完成 / 需完成">{progress.done}/{progress.target}</span>}
                        {task.skipped && <span className="text-xs no-underline">跳过，已补在末尾</span>}
                        {slipped > 0 && <span className="rounded-full bg-paddle-soft px-1.5 text-[11px] font-bold text-paddle no-underline" title={`原定 ${task.originalDate}`}>顺延 {slipped} 天</span>}
                      </p>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        <Link href={`/?goal=${task.planId}`} className="hover:text-ink">{plan?.goal}</Link>
                        {" · "}
                        {task.minutes ? `${task.minutes}′` : step?.estimatedDuration !== "待估算" ? step?.estimatedDuration : ""}
                        {blockedBy.length > 0 && <span title={`先完成：${blockedBy.map((t) => t!.title).join("、")}`}> · 🔒</span>}
                      </p>
                      {!task.done && (task.acceptance || task.description) && (
                        <div className="mt-1 hidden text-xs leading-relaxed text-muted-foreground group-hover:block group-focus-within:block">
                          {task.acceptance && <p className="font-medium text-ink/70">✓ {task.acceptance}</p>}
                          {task.description && <p className="whitespace-pre-wrap">{task.description}</p>}
                        </div>
                      )}
                    </div>
                    {task.kind === "occurrence" && !task.done && !task.skipped && (
                      <button onClick={() => skip(task.id)} title="这次跳过，补在末尾" className="p-1 text-xs text-muted-foreground opacity-0 group-hover:opacity-100 focus:opacity-100 hover:text-ink">跳过</button>
                    )}
                    {task.kind !== "occurrence" && <button
                      onClick={() => remove(task.id)}
                      aria-label={`移除日程 ${title}`}
                      title="移出日程"
                      className="p-1 text-muted-foreground opacity-0 group-hover:opacity-100 focus:opacity-100 hover:text-paddle"
                    >
                      <X size={14} />
                    </button>}
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </section>
  );
}
