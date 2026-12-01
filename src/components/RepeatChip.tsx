"use client";
import { Repeat } from "lucide-react";
import type { PlanResponse, PlanStep } from "@/features/goals/types";
import { useStore } from "@/lib/store";
import { describeRule, habitProgress, seriesKey, stepKind } from "@/lib/scheduler";

/** A repeating checkpoint: ↻ done/total. The count is the AI's; nothing to set here. */
export function RepeatChip({ plan, step }: { plan: PlanResponse; step: PlanStep }) {
  const tasks = useStore((s) => s.tasks);
  const rule = step.recurrence;
  if (stepKind(step) !== "habit" || !rule) return null;
  const p = habitProgress(rule, tasks, seriesKey(plan.id, step.id));
  return (
    <span title={describeRule(rule)} className="inline-flex items-center gap-1 rounded-md bg-ink/5 px-2 py-1 text-xs font-semibold tabular-nums">
      <Repeat size={13} className="text-paddle" /> {p.done}/{p.target}
    </span>
  );
}
