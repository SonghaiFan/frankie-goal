"use client";
import { Check, ChevronRight, Loader2 } from "lucide-react";
import type { PlanResponse } from "@/features/goals/types";
import { useStore } from "@/lib/store";
import { localDate } from "@/lib/goal-data";
import { addDays } from "@/lib/scheduler";
import { findPath, isCleared, isHabit, LEAF_MINUTES, stepInPlan } from "@/lib/days";
import { CopyTaskPrompt } from "./CopyTaskPrompt";
import PlanStepItem from "@/features/goals/components/PlanStepItem";
import { RepeatChip } from "./RepeatChip";
import { splitProgress } from "./ChapterPath";

/**
 * One layer down the rabbit hole: a checkpoint and the ordered pieces it was split into.
 * Each piece that is still bigger than an hour can be split again; a split piece opens the next layer.
 */
export function StepLayer({ plan, stepId, splitting, onOpen, onClimb }: {
  plan: PlanResponse;
  stepId: string;
  /** The step being split by the AI right now, if any. */
  splitting: string | null;
  onOpen: (stepId: string) => void;
  /** Go back up: to the chapter (depth -1) or to an ancestor step (its index in the path). */
  onClimb: (depth: number) => void;
}) {
  const tasks = useStore((s) => s.tasks), language = useStore((s) => s.language);
  const where = findPath(plan, stepId);
  if (!where) return null;
  const step = where.path.at(-1)!;
  const today = localDate(new Date());
  const kids = step.children ?? [];
  const label = (at?: { date: string; done: boolean }) =>
    at && { label: at.date === today ? "今天" : at.date === addDays(today, 1) ? "明天" : at.date.slice(5).replace("-", "/"), done: at.done };

  return (
    <section aria-label={step.title} className="step-layer space-y-6">
      <nav aria-label="所在位置" className="flex flex-wrap items-center gap-1 text-sm text-muted-foreground">
        <button type="button" onClick={() => onClimb(-1)} className="hover:text-ink">{where.phase.title}</button>
        {where.path.slice(0, -1).map((s, i) => (
          <span key={s.id} className="flex items-center gap-1">
            <ChevronRight size={13} />
            <button type="button" onClick={() => onClimb(i)} className="hover:text-ink">{s.title}</button>
          </span>
        ))}
      </nav>
      <header className="space-y-1">
        <h2 className={`flex items-center gap-3 text-2xl md:text-3xl font-extrabold tracking-tight ${isCleared(step) ? "text-muted-foreground line-through" : ""}`}>
          {step.title}
          {isCleared(step) && <Check size={22} className="text-paddle" />}
        </h2>
        {step.description && <p className="max-w-2xl text-sm text-muted-foreground">{step.description}</p>}
      </header>
      {splitting === step.id && !kids.length ? (
        <p role="status" className="flex items-center gap-2 text-sm text-paddle"><Loader2 size={14} className="animate-spin" /> 在拆成一小时以内的小关卡…</p>
      ) : (
        <ol aria-label="下一层">
          {kids.map((kid) => (
            <PlanStepItem key={kid.id} step={kid} language={language} disabled={Boolean(splitting)}
              planned={label(stepInPlan(plan, kid, tasks, today))}
              onBreakdown={onOpen}
              child={splitProgress(kid)}
              muted={isCleared(kid)}
              action={<>
                <CopyTaskPrompt compact plan={plan} stepId={kid.id} title={kid.title} />
                <RepeatChip plan={plan} step={kid} />
                {splitting === kid.id && <Loader2 size={14} className="animate-spin text-paddle" />}
                {!isHabit(kid) && isCleared(kid) && (
                  <span aria-label="已拿下" className="grid h-6 w-6 place-items-center rounded-full bg-ink text-paper"><Check size={12} strokeWidth={3} /></span>
                )}
              </>}
            />
          ))}
        </ol>
      )}
      {!kids.length && splitting !== step.id && (
        <p className="text-sm text-muted-foreground">一次就能做完（{LEAF_MINUTES} 分钟以内），排进计划时直接上清单。</p>
      )}
    </section>
  );
}
