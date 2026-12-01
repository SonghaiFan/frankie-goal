"use client";
import { useEffect, useRef, useState } from "react";
import { CalendarPlus, Check, Diamond, Repeat } from "lucide-react";
import { toast } from "sonner";
import type { PlanPhase, PlanResponse, PlanStep, Recurrence, WorkKind } from "@/features/goals/types";
import { useStore } from "@/lib/store";
import { localDate } from "@/lib/goal-data";
import { addDays, describeRule, habitProgress, parseFrequency, seriesKey, stepKind } from "@/lib/scheduler";

const WEEK = ["日", "一", "二", "三", "四", "五", "六"];
const ORDER = [1, 2, 3, 4, 5, 6, 0];

function minutesFrom(text: string) {
  const h = text.match(/(\d+(?:\.\d+)?)\s*(?:小时|hours?|h\b)/i), m = text.match(/(\d+)\s*(?:分钟|分|min)/i);
  return Math.ceil(Number(h?.[1] || 0) * 60 + Number(m?.[1] || 0)) || 30;
}

/**
 * The trailing control on a step row. One glance says how this leaf reaches the calendar:
 * a date (once), ↻ rule + done/target (habit), or ◆ date (milestone). Click to change.
 */
export function StepSchedule({ plan, phase, step }: { plan: PlanResponse; phase: PlanPhase; step: PlanStep }) {
  const tasks = useStore((s) => s.tasks);
  const schedule = useStore((s) => s.scheduleTask);
  const setKind = useStore((s) => s.setStepKind);
  const [open, setOpen] = useState(false);
  const today = localDate(new Date());
  const kind = stepKind(step, phase);
  const mine = tasks.filter((t) => t.planId === plan.id && t.stepId === step.id);
  const session = mine.find((t) => (t.kind ?? "session") === "session");
  const daily = mine.some((t) => t.batchId);
  const short = (d: string) => (d === today ? "今天" : d.slice(5).replace("-", "/"));

  let chip: React.ReactNode;
  if (kind === "habit") {
    const rule = step.recurrence;
    const p = rule ? habitProgress(rule, tasks, seriesKey(plan.id, step.id)) : null;
    chip = rule ? (
      <><Repeat size={13} /> <span className="tabular-nums">{p!.done}/{p!.target}</span></>
    ) : (
      <><Repeat size={13} /> 设频率</>
    );
  } else if (kind === "milestone") {
    chip = <><Diamond size={12} /> {step.milestoneDate ? short(step.milestoneDate) : "设日期"}</>;
  } else if (session) {
    chip = <>{session.done ? <Check size={13} /> : <CalendarPlus size={13} />}{daily ? `${mine.filter((t) => t.done).length}/${mine.length}` : short(session.date)}</>;
  } else {
    chip = <CalendarPlus size={14} />;
  }
  const quiet = kind === "once" && !session;
  const warn = (kind === "habit" && !step.recurrence) || (kind === "milestone" && !step.milestoneDate);

  return (
    <span className="relative inline-flex" onClick={(e) => e.stopPropagation()}>
      <button
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        title={kind === "habit" && step.recurrence ? describeRule(step.recurrence) : kind === "habit" ? "习惯：设置频率" : kind === "milestone" ? "节点" : session ? "改日期或类型" : "排进日程"}
        onClick={() => setOpen((o) => !o)}
        className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold tabular-nums transition-opacity ${
          warn ? "bg-paddle-soft text-paddle" :
          quiet ? "text-muted-foreground opacity-0 group-hover:opacity-100 focus:opacity-100 hover:text-ink" :
          session?.done ? "text-muted-foreground" : "bg-ink/5 text-ink"
        }`}
      >
        {chip}
      </button>
      {open && (
        <KindEditor
          plan={plan} phase={phase} step={step} kind={kind}
          date={session?.date} daily={daily}
          onClose={() => setOpen(false)}
          onPickDate={(d) => {
            try { schedule(plan.id, step.id, d); toast.success(`已排到 ${short(d)}`); setOpen(false); }
            catch (e) { toast.error((e as Error).message); }
          }}
          onSave={(change) => {
            try { setKind(plan.id, step.id, change); setOpen(false); }
            catch (e) { toast.error((e as Error).message); }
          }}
        />
      )}
    </span>
  );
}

function KindEditor({ plan, phase, step, kind: initial, date, daily, onClose, onPickDate, onSave }: {
  plan: PlanResponse; phase: PlanPhase; step: PlanStep; kind: WorkKind; date?: string; daily: boolean;
  onClose: () => void; onPickDate: (d: string) => void;
  onSave: (c: { kind: WorkKind; recurrence?: Recurrence; milestoneDate?: string }) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const today = localDate(new Date());
  const [kind, setKind] = useState<WorkKind>(initial);
  const guess = step.recurrence ?? parseFrequency([phase.frequency, step.title, step.description].filter(Boolean).join(" "), minutesFrom(step.estimatedDuration), today, plan.planning?.endDate ?? addDays(today, 27));
  const [every, setEvery] = useState<"day" | "times" | "weekdays">(guess?.every === "day" ? "day" : guess?.weekdays?.length ? "weekdays" : "times");
  const [times, setTimes] = useState(guess?.timesPerPeriod ?? 3);
  const [weekdays, setWeekdays] = useState<number[]>(guess?.weekdays ?? [1, 3, 5]);
  const [minutes, setMinutes] = useState(guess?.minutes ?? minutesFrom(step.estimatedDuration));
  const [endBy, setEndBy] = useState<"until" | "count">(guess?.count ? "count" : "until");
  const [until, setUntil] = useState(guess?.until ?? plan.planning?.endDate ?? addDays(today, 27));
  const [count, setCount] = useState(guess?.count ?? 12);
  const [start, setStart] = useState(guess?.start && guess.start > today ? guess.start : today);
  const [milestone, setMilestone] = useState(step.milestoneDate ?? date ?? addDays(today, 14));

  useEffect(() => {
    const close = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) onClose(); };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", close); document.removeEventListener("keydown", esc); };
  }, [onClose]);

  const rule: Recurrence = {
    every: every === "day" ? "day" : "week", minutes, start,
    ...(every === "times" ? { timesPerPeriod: times } : {}),
    ...(every === "weekdays" ? { weekdays: [...weekdays].sort() } : {}),
    ...(endBy === "until" ? { until } : { count }),
    ...(guess?.source ? { source: guess.source } : {}),
  };
  const field = "rounded-md border-b-2 border-ink/20 bg-transparent px-1 font-bold tabular-nums focus:border-paddle focus:outline-none";
  const seg = (on: boolean) => `rounded-md px-2.5 py-1 text-xs font-semibold ${on ? "bg-white text-ink shadow-sm" : "text-muted-foreground hover:text-ink"}`;

  return (
    <div ref={box} role="dialog" aria-label={`${step.title} 的安排方式`}
      className="absolute right-0 top-full z-40 mt-2 w-[19rem] space-y-4 rounded-2xl border border-ink/10 bg-white p-4 text-sm shadow-xl">
      <div role="radiogroup" aria-label="类型" className="inline-flex rounded-lg bg-ink/5 p-1">
        {([["once", "单次"], ["habit", "↻ 习惯"], ["milestone", "◆ 节点"]] as const).map(([k, l]) => (
          <button key={k} type="button" role="radio" aria-checked={kind === k} className={seg(kind === k)} onClick={() => setKind(k)}>{l}</button>
        ))}
      </div>

      {kind === "once" && (
        <div className="space-y-3">
          <p className="text-muted-foreground">{daily ? "已拆成每日行动，到「排进日历」里调整。" : "做完一次就算完成。"}</p>
          {!daily && (
            <label className="flex items-center gap-2">
              <span className="text-muted-foreground">排在</span>
              <input type="date" defaultValue={date ?? today} className={field} aria-label="日期"
                onChange={(e) => e.target.value && onPickDate(e.target.value)} />
            </label>
          )}
          {initial !== "once" && <SaveButton onClick={() => onSave({ kind: "once" })} label="改为单次" />}
        </div>
      )}

      {kind === "habit" && (
        <div className="space-y-3">
          <div className="inline-flex rounded-lg bg-ink/5 p-1">
            <button type="button" className={seg(every === "day")} onClick={() => setEvery("day")}>每天</button>
            <button type="button" className={seg(every === "times")} onClick={() => setEvery("times")}>每周几次</button>
            <button type="button" className={seg(every === "weekdays")} onClick={() => setEvery("weekdays")}>指定星期</button>
          </div>
          {every === "times" && (
            <p className="text-muted-foreground">每周 <input aria-label="每周次数" type="number" min={1} max={7} value={times} onChange={(e) => setTimes(Math.min(7, Math.max(1, Number(e.target.value))))} className={`${field} w-10 text-center`} /> 次，日子自动挑</p>
          )}
          {every === "weekdays" && (
            <div className="flex gap-1">
              {ORDER.map((d) => {
                const on = weekdays.includes(d);
                return (
                  <button key={d} type="button" aria-pressed={on} onClick={() => setWeekdays(on ? weekdays.filter((x) => x !== d) : [...weekdays, d])}
                    className={`grid h-8 w-8 place-items-center rounded-full text-xs font-semibold ${on ? "bg-ink text-paper" : "text-muted-foreground hover:bg-ink/5"}`}>{WEEK[d]}</button>
                );
              })}
            </div>
          )}
          <p className="leading-loose text-muted-foreground">
            每次 <input aria-label="每次分钟" type="number" min={1} max={480} value={minutes} onChange={(e) => setMinutes(Math.max(1, Number(e.target.value)))} className={`${field} w-12 text-center`} /> 分钟，
            从 <input aria-label="开始日期" type="date" value={start} onChange={(e) => e.target.value && setStart(e.target.value)} className={field} />
          </p>
          <p className="leading-loose text-muted-foreground">
            <button type="button" onClick={() => setEndBy(endBy === "until" ? "count" : "until")} className="font-semibold text-ink underline decoration-dotted underline-offset-4">{endBy === "until" ? "做到" : "做满"}</button>{" "}
            {endBy === "until"
              ? <input aria-label="截止日期" type="date" value={until} min={start} onChange={(e) => e.target.value && setUntil(e.target.value)} className={field} />
              : <><input aria-label="总次数" type="number" min={1} max={1000} value={count} onChange={(e) => setCount(Math.max(1, Number(e.target.value)))} className={`${field} w-14 text-center`} /> 次</>}
            ，漏掉的补在最后
          </p>
          <SaveButton disabled={every === "weekdays" && !weekdays.length} onClick={() => onSave({ kind: "habit", recurrence: rule })} label={step.recurrence ? "更新习惯" : "排进日历"} />
        </div>
      )}

      {kind === "milestone" && (
        <div className="space-y-3">
          <label className="flex items-center gap-2">
            <span className="text-muted-foreground">固定在</span>
            <input type="date" value={milestone} onChange={(e) => e.target.value && setMilestone(e.target.value)} className={field} aria-label="节点日期" />
          </label>
          <p className="text-xs text-muted-foreground">它前面的行动排到这天之后会标红。</p>
          <SaveButton onClick={() => onSave({ kind: "milestone", milestoneDate: milestone })} label="设为节点" />
        </div>
      )}
    </div>
  );
}

function SaveButton({ onClick, label, disabled }: { onClick: () => void; label: string; disabled?: boolean }) {
  return (
    <button type="button" disabled={disabled} onClick={onClick}
      className="w-full rounded-lg bg-paddle py-2 text-sm font-bold text-white hover:bg-paddle-dark disabled:opacity-40">
      {label}
    </button>
  );
}
