"use client";
import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Diamond, Repeat } from "lucide-react";
import { useStore } from "@/lib/store";
import { localDate, parseLocalDate, type ScheduledTask } from "@/lib/goal-data";
import { addDays, findStep, habitProgress, milestoneConflicts, moveTask, taskKind } from "@/lib/scheduler";

/**
 * Same data as the calendar tree, seen as dependencies over time.
 * Rows = leaves (grouped by goal). Sessions are blocks, habit runs are squares,
 * milestones are diamonds. Drag a block to pin it to a day: dependents follow, conflicts turn red.
 */

const COL = 28, ROW = 32, LABEL = 200;
const WEEK = ["日", "一", "二", "三", "四", "五", "六"];

interface Row { key: string; planId: string; label: string; kind: "session" | "occurrence" | "milestone"; tasks: ScheduledTask[]; habit?: { done: number; target: number } }

export function GanttView() {
  const tasks = useStore((s) => s.tasks);
  const plans = useStore((s) => s.plans);
  const commitMove = useStore((s) => s.moveTask);
  const setKind = useStore((s) => s.setStepKind);
  const today = localDate(new Date());
  const [drag, setDrag] = useState<{ id: string; x0: number; dx: number } | null>(null);
  const scroller = useRef<HTMLDivElement>(null);

  // Live preview of a drag: the pure scheduler, not the store.
  const dragDays = drag ? Math.round(drag.dx / COL) : 0;
  const dragged = drag ? tasks.find((t) => t.id === drag.id) : undefined;
  const preview = useMemo(() => {
    if (!dragged || !dragDays) return tasks;
    const to = addDays(dragged.date, dragDays);
    if (taskKind(dragged) === "milestone") return tasks.map((t) => (t.id === dragged.id ? { ...t, date: to } : t));
    return moveTask(tasks, plans, dragged.id, to, today).tasks;
  }, [tasks, plans, dragged, dragDays, today]);

  const visible = preview.filter((t) => plans.some((p) => p.id === t.planId));
  const late = useMemo(() => new Set(milestoneConflicts(preview, plans).flatMap((c) => [c.taskId, c.milestoneId])), [preview, plans]);

  const { start, days } = useMemo(() => {
    const dates = [...visible.map((t) => t.date), ...visible.map((t) => t.originalDate ?? t.date), today].sort();
    const s = addDays(dates[0] < addDays(today, -3) ? dates[0] : addDays(today, -3), 0);
    const e = addDays(dates.at(-1)!, 3);
    const n = Math.min(180, Math.max(14, Math.round((parseLocalDate(e).getTime() - parseLocalDate(s).getTime()) / 86400000) + 1));
    return { start: s, days: Array.from({ length: n }, (_, i) => addDays(s, i)) };
  }, [visible, today]);
  const col = (d: string) => Math.round((parseLocalDate(d).getTime() - parseLocalDate(start).getTime()) / 86400000);

  // Group by goal, then by leaf; leaf order follows the goal's step order.
  const groups = useMemo(() => {
    return plans
      .map((plan) => {
        const order = plan.phases.flatMap((p) => p.steps.map((s) => s.id));
        const rows = new Map<string, Row>();
        for (const t of visible.filter((x) => x.planId === plan.id)) {
          const kind = taskKind(t);
          const key = t.seriesId ?? t.sourceKey ?? `${t.planId}:${t.stepId}:${kind}`;
          const step = findStep(plans, t.planId, t.stepId)?.step;
          const label = (t.sourcePath?.at(-1) ?? step?.title ?? t.title ?? "行动");
          if (!rows.has(key)) rows.set(key, { key, planId: plan.id, label, kind, tasks: [] });
          rows.get(key)!.tasks.push(t);
        }
        for (const r of rows.values()) {
          if (r.kind === "occurrence") {
            const rule = findStep(plans, r.planId, r.tasks[0].stepId)?.step.recurrence;
            if (rule) r.habit = habitProgress(rule, tasks, r.key);
          }
        }
        const list = [...rows.values()].sort((a, b) => order.indexOf(a.tasks[0].stepId) - order.indexOf(b.tasks[0].stepId) || a.tasks[0].date.localeCompare(b.tasks[0].date));
        return { plan, rows: list };
      })
      .filter((g) => g.rows.length);
  }, [plans, visible, tasks]);

  if (!groups.length) return <p className="text-sm text-muted-foreground">还没有排进日程的事。</p>;

  // Row index of each task, for dependency lines.
  const rowOf = new Map<string, number>();
  let index = 0;
  const flat: ({ type: "goal"; plan: (typeof groups)[number]["plan"] } | { type: "row"; row: Row; i: number })[] = [];
  for (const g of groups) {
    flat.push({ type: "goal", plan: g.plan });
    index++;
    for (const r of g.rows) {
      for (const t of r.tasks) rowOf.set(t.id, index);
      flat.push({ type: "row", row: r, i: index });
      index++;
    }
  }
  const height = index * ROW;
  const width = days.length * COL;
  const byId = new Map(visible.map((t) => [t.id, t]));
  const links = visible.flatMap((t) => (t.dependsOn ?? []).map((d) => [byId.get(d), t] as const)).filter(([a]) => a) as [ScheduledTask, ScheduledTask][];

  const startDrag = (t: ScheduledTask) => (e: React.PointerEvent) => {
    if (t.done || t.skipped || taskKind(t) === "occurrence") return;
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    setDrag({ id: t.id, x0: e.clientX, dx: 0 });
  };
  const onMove = (e: React.PointerEvent) => drag && setDrag({ ...drag, dx: e.clientX - drag.x0 });
  const endDrag = () => {
    if (drag && dragged && dragDays) {
      const to = addDays(dragged.date, dragDays);
      if (taskKind(dragged) === "milestone") setKind(dragged.planId, dragged.stepId, { kind: "milestone", milestoneDate: to });
      else commitMove(dragged.id, to);
    }
    setDrag(null);
  };

  return (
    <div className="relative select-none" onPointerMove={onMove} onPointerUp={endDrag} onPointerCancel={() => setDrag(null)}>
      <div ref={scroller} className="overflow-x-auto pb-2">
        <div className="relative" style={{ width: LABEL + width }}>
          {/* header */}
          <div className="sticky top-0 z-10 flex h-10 items-end bg-paper" style={{ paddingLeft: LABEL }}>
            {days.map((d) => {
              const isToday = d === today, wd = parseLocalDate(d).getDay();
              return (
                <div key={d} style={{ width: COL }} className={`text-center text-[10px] leading-tight tabular-nums ${isToday ? "font-bold text-paddle" : wd === 0 || wd === 6 ? "text-ink/30" : "text-muted-foreground"}`}>
                  {d.endsWith("-01") || d === start ? <div className="font-semibold">{Number(d.slice(5, 7))}月</div> : null}
                  <div>{Number(d.slice(8))}</div>
                  <div className="opacity-60">{WEEK[wd]}</div>
                </div>
              );
            })}
          </div>

          <div className="relative" style={{ height }}>
            {/* week bands + today line */}
            {days.map((d, i) => parseLocalDate(d).getDay() === 1 && (
              <div key={d} aria-hidden="true" className="absolute top-0 bottom-0 border-l border-ink/[0.06]" style={{ left: LABEL + i * COL }} />
            ))}
            <div aria-hidden="true" className="absolute top-0 bottom-0 w-[2px] bg-paddle/70" style={{ left: LABEL + col(today) * COL + COL / 2 - 1 }} />

            {/* rows */}
            {flat.map((item) =>
              item.type === "goal" ? (
                <div key={`g-${item.plan.id}`} className="absolute left-0 right-0 flex items-end pb-1" style={{ top: rowOf.size >= 0 ? flat.indexOf(item) * ROW : 0, height: ROW }}>
                  <Link href={`/?goal=${item.plan.id}`} className="sticky left-0 z-[5] truncate bg-paper pr-3 text-sm font-extrabold hover:text-paddle" style={{ width: LABEL }}>{item.plan.goal}</Link>
                </div>
              ) : (
                <div key={item.row.key} className="group absolute left-0 right-0 hover:bg-white/60" style={{ top: item.i * ROW, height: ROW }}>
                  <div className="sticky left-0 z-[5] flex h-full items-center gap-1.5 bg-paper pl-3 pr-3 text-xs group-hover:bg-[#f8f7f4]" style={{ width: LABEL }}>
                    {item.row.kind === "occurrence" && <Repeat size={12} className="shrink-0 text-paddle" />}
                    {item.row.kind === "milestone" && <Diamond size={11} className="shrink-0 text-paddle" />}
                    <span className="truncate" title={item.row.label}>{item.row.label}</span>
                    {item.row.habit && <span className="ml-auto shrink-0 font-semibold tabular-nums text-muted-foreground">{item.row.habit.done}/{item.row.habit.target}</span>}
                  </div>
                  {/* span line for multi-session leaves */}
                  {item.row.kind === "session" && item.row.tasks.length > 1 && (() => {
                    const cs = item.row.tasks.map((t) => col(t.date));
                    return <div aria-hidden="true" className="absolute top-1/2 h-px bg-ink/20" style={{ left: LABEL + Math.min(...cs) * COL + COL / 2, width: (Math.max(...cs) - Math.min(...cs)) * COL }} />;
                  })()}
                  {item.row.tasks.map((t) => {
                    const x = LABEL + col(t.date) * COL;
                    const kind = taskKind(t);
                    const isLate = late.has(t.id);
                    const moving = drag?.id === t.id;
                    const ghost = t.originalDate && t.originalDate !== t.date && !t.done;
                    const title = `${t.title ?? item.row.label} · ${t.date}${t.minutes ? ` · ${t.minutes}′` : ""}`;
                    return (
                      <span key={t.id}>
                        {ghost && <span aria-hidden="true" className="absolute top-[7px] h-[18px] rounded border border-dashed border-ink/30" style={{ left: LABEL + col(t.originalDate!) * COL + 3, width: COL - 6 }} />}
                        {kind === "occurrence" ? (
                          <span title={title} className={`absolute top-[10px] h-3 w-3 rounded-[3px] ${t.done ? "bg-ink" : t.skipped ? "border border-dashed border-ink/40" : "border-2 border-ink"}`} style={{ left: x + COL / 2 - 6 }} />
                        ) : kind === "milestone" ? (
                          <span title={title} role="button" tabIndex={0} aria-label={`拖动节点 ${title}`} onPointerDown={startDrag(t)}
                            className={`absolute top-[8px] h-4 w-4 rotate-45 cursor-ew-resize rounded-[2px] ${isLate ? "bg-paddle" : "bg-ink"} ${moving ? "ring-2 ring-paddle/40" : ""}`} style={{ left: x + COL / 2 - 8 }} />
                        ) : (
                          <span title={title} role="button" tabIndex={0} aria-label={`拖动 ${title}`} onPointerDown={startDrag(t)}
                            className={`absolute top-[7px] h-[18px] rounded transition-[left] duration-150 ${t.done ? "bg-ink/20 cursor-default" : isLate ? "bg-paddle cursor-ew-resize" : t.pinned ? "bg-ink cursor-ew-resize ring-1 ring-offset-1 ring-ink/40" : "bg-ink/80 cursor-ew-resize hover:bg-ink"} ${moving ? "shadow-lg ring-2 ring-paddle/40" : ""}`}
                            style={{ left: x + 3, width: COL - 6 }} />
                        )}
                      </span>
                    );
                  })}
                </div>
              ),
            )}

            {/* dependencies */}
            <svg aria-hidden="true" className="pointer-events-none absolute left-0 top-0" width={LABEL + width} height={height}>
              {links.map(([a, b]) => {
                const x1 = LABEL + col(a.date) * COL + COL - 3, y1 = rowOf.get(a.id)! * ROW + ROW / 2;
                const x2 = LABEL + col(b.date) * COL + 3, y2 = rowOf.get(b.id)! * ROW + ROW / 2;
                const xm = Math.max(x1 + 4, Math.min(x2 - 4, x1 + 8));
                return <path key={`${a.id}-${b.id}`} d={`M${x1} ${y1}H${xm}V${y2}H${x2}`} fill="none" stroke={late.has(b.id) ? "#D7282F" : "rgba(24,25,23,.3)"} strokeWidth={1} />;
              })}
            </svg>
          </div>
        </div>
      </div>
      {drag && dragDays !== 0 && dragged && (
        <p role="status" className="mt-2 text-xs font-semibold text-paddle">
          {dragged.date.slice(5).replace("-", "/")} → {addDays(dragged.date, dragDays).slice(5).replace("-", "/")}
          {preview.filter((t, i) => t.date !== tasks[i]?.date && t.id !== dragged.id).length > 0 &&
            `，后面 ${preview.filter((t, i) => t.date !== tasks[i]?.date && t.id !== dragged.id).length} 项跟着移动`}
          {late.size > 0 && "，节点冲突"}
        </p>
      )}
    </div>
  );
}
