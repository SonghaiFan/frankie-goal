"use client";
import { useState } from "react";
import { Check, ChevronDown, ChevronUp, CornerDownRight, Lock, RotateCcw } from "lucide-react";
import type { PlanPhase, PlanResponse, PlanStep } from "@/features/goals/types";
import { detailChapterAsync, chapterJobKey, useJobs } from "@/lib/jobs";
import { useStore } from "@/lib/store";
import { localDate } from "@/lib/goal-data";
import { addDays } from "@/lib/scheduler";
import { isCleared, leavesOf, LEAF_MINUTES, planStatus, stepInPlan, chapterProgress, isHabit } from "@/lib/days";
import { ask } from "@/lib/coach-feedback";
import { CopyTaskPrompt } from "./CopyTaskPrompt";
import PlanStepItem from "@/features/goals/components/PlanStepItem";
import { PaddleMark } from "./Paddle";
import { Button } from "./ui/button";

/** Pass, "not yet" and skip, including detailing the chapter that opens next. */
export function useChapterActions(plan: PlanResponse) {
  const close = useStore((s) => s.closeChapter);
  const busy = useJobs((s) => s.active[chapterJobKey(plan.id)] ?? null);
  return {
    busy,
    pass: async (phase: PlanPhase) => {
      if (useJobs.getState().active[chapterJobKey(plan.id)]) return;
      const next = close(plan.id, phase.id, "done");
      if (next) await detailChapterAsync(plan.id, next, "open");
    },
    notYet: (phase: PlanPhase) => detailChapterAsync(plan.id, phase.id, "extend"),
    skip: async (phase: PlanPhase) => {
      if (useJobs.getState().active[chapterJobKey(plan.id)]) return;
      if (!(await ask(`跳过「${phase.title}」？`, "跳过"))) return;
      const fresh = useStore.getState().plans.find((p) => p.id === plan.id);
      if (!fresh?.phases.some((p) => p.id === phase.id && p.status !== "done" && p.status !== "skipped")) return;
      const next = close(plan.id, phase.id, "skipped");
      if (next) await detailChapterAsync(plan.id, next, "open");
    },
  };
}

const dot = "grid shrink-0 place-items-center rounded-full";

function splitProgress(step: PlanStep) {
  if (!step.children?.length) return undefined;
  const leaves = leavesOf(step);
  return { steps: leaves.length, done: leaves.filter(isCleared).length };
}

function plannedLabel(at: { date: string; done: boolean } | undefined, today: string) {
  if (!at) return undefined;
  const label = at.date === today ? "今天" : at.date === addDays(today, 1) ? "明天" : at.date.slice(5).replace("-", "/");
  return { label, done: at.done };
}

export function ChapterPath({
  plan, onBreakdown, stepAction, addStep, expanded = [], stepStatus,
}: {
  plan: PlanResponse;
  onBreakdown: (stepId: string) => void;
  stepAction?: (step: PlanStep) => React.ReactNode;
  addStep?: React.ReactNode;
  expanded?: string[];
  stepStatus?: (step: PlanStep) => React.ReactNode;
}) {
  const tasks = useStore((s) => s.tasks), language = useStore((s) => s.language);
  const reopenChapter = useStore((s) => s.reopenChapter);
  const resetPlan = useStore((s) => s.resetPlan);
  const today = localDate(new Date());
  const actions = useChapterActions(plan);
  const [peek, setPeek] = useState<string | null>(null);
  const chapters = plan.phases;
  const status = planStatus(plan, tasks);
  const allDone = status === "done";
  const allSkipped = status === "skipped";

  function renderStep(step: PlanStep, fallbackKey: string): React.ReactNode {
    const habit = isHabit(step);
    const open = expanded.includes(step.id);
    const kids = step.children ?? [];
    const status = stepStatus?.(step);
    return (
      <PlanStepItem key={step.id || fallbackKey} step={step} language={language}
        planned={plannedLabel(stepInPlan(plan, step, tasks, today), today)}
        onBreakdown={onBreakdown} child={splitProgress(step)}
        expanded={open}
        detail={
          <div className="step-branch">
            {status}
            {kids.length > 0 && (
              <ol aria-label={`${step.title}：下一层`}>
                {kids.map((kid, k) => renderStep(kid, `${step.id}-${k}`))}
              </ol>
            )}
            {!kids.length && !status && (
              <p className="py-2 text-sm text-muted-foreground">一次就能做完（{LEAF_MINUTES} 分钟以内），排进计划时直接上清单。</p>
            )}
            {/* The way back up from the end of a long layer; the row itself folds it too. */}
            <button type="button" onClick={() => onBreakdown(step.id)} className="step-fold">
              <ChevronUp size={13} aria-hidden /> 收起<span className="sr-only">「{step.title}」</span>
            </button>
          </div>
        }
        action={<>
          <CopyTaskPrompt compact plan={plan} stepId={step.id} title={step.title} />
          {stepAction?.(step)}
          {/* Read-only here: checkpoints are cleared in the plan. */}
          {!habit && isCleared(step) && (
            <span aria-label="已拿下" title="已拿下" className="grid h-6 w-6 place-items-center rounded-full bg-ink text-paper">
              <Check size={12} strokeWidth={3} />
            </span>
          )}
        </>}
        muted={isCleared(step)}
      />
    );
  }

  return (
    <ol aria-label="章节" className="chapter-path relative">
      {chapters.map((phase, i) => {
        const status = phase.status ?? (i === 0 ? "current" : "locked");
        const current = status === "current";
        const progress = chapterProgress(plan, phase, tasks);
        const last = i === chapters.length - 1;
        const open = current || peek === phase.id;
        return (
          <li key={phase.id || `chapter-${i}`} data-status={status} className="chapter-row group/ch relative flex gap-2 sm:gap-5 pb-10">
            {!last && <span aria-hidden className={`absolute left-[19px] top-10 bottom-0 w-0.5 ${status === "done" || status === "skipped" ? "bg-ink" : "bg-ink/10"}`} />}
            <div className="w-10 shrink-0 flex justify-center">
              {status === "done" ? <span className={`${dot} h-8 w-8 mt-1 bg-ink text-paper`}><Check size={16} strokeWidth={3} /></span> :
               status === "skipped" ? <span className={`${dot} h-8 w-8 mt-1 border-2 border-ink text-xs font-bold`} title="跳过">↷</span> :
               current ? <span className={`${dot} chapter-now h-10 w-10 bg-paddle text-lg font-black text-white`}>{i + 1}</span> :
               <span className={`${dot} h-8 w-8 mt-1 border-2 border-dashed border-ink/25 text-ink/30`}><Lock size={13} /></span>}
            </div>
            <div className={`min-w-0 flex-1 ${current ? "chapter-surface" : "pt-1"}`}>
              <button type="button" disabled={current} onClick={() => setPeek(peek === phase.id ? null : phase.id)}
                className={`flex w-full flex-wrap items-baseline gap-2 text-left ${current ? "cursor-default" : "hover:text-ink"}`}>
                <span className={`${current ? "text-2xl md:text-4xl font-black tracking-tight leading-[1.05]" : "text-base font-semibold"} ${status === "locked" ? "text-ink/40" : ""}`}>
                  {phase.title}
                </span>
                {!current && (status === "done" || status === "skipped") && (
                  <span className="text-xs text-muted-foreground">{status === "skipped" ? "跳过" : progress.days ? `${progress.days} 天通关` : "通关"}</span>
                )}
                {!current && phase.steps.length > 0 && <ChevronDown size={14} className={`ml-auto text-muted-foreground transition-transform ${open ? "rotate-180" : ""}`} />}
              </button>
              {(phase.outcome || phase.description) && <p className={`mt-1 text-sm ${status === "locked" ? "text-ink/35" : "text-muted-foreground"}`}>{phase.outcome || phase.description}</p>}

              {current && (
                <div className="mt-4 space-y-6">
                  <Progress {...progress} />
                  <section aria-label="关卡">
                    <ol>
                      {phase.steps.map((step, k) => renderStep(step, `step-${k}`))}
                    </ol>
                    {addStep}
                  </section>
                  <button type="button" disabled={Boolean(actions.busy)} onClick={() => void actions.skip(phase)} className="block text-xs text-muted-foreground hover:text-ink disabled:opacity-50">
                    <CornerDownRight size={12} className="mr-1 inline" />跳过这章
                  </button>
                </div>
              )}

              {!current && open && (
                <ol className="mt-3 space-y-1 text-sm text-muted-foreground">
                  {phase.steps.map((s) => <li key={s.id} className={isCleared(s) ? "line-through" : ""}>{s.title}</li>)}
                </ol>
              )}
              {status === "skipped" && (
                <button
                  type="button"
                  onClick={() => reopenChapter(plan.id, phase.id)}
                  className="mt-1.5 inline-flex items-center gap-1 text-xs font-semibold text-paddle hover:text-ink"
                >
                  <RotateCcw size={12} aria-hidden /> 恢复这章
                </button>
              )}
              {status === "locked" && (
                <button type="button" disabled={Boolean(actions.busy)} onClick={() => void actions.skip(phase)}
                  className="mt-1 text-xs text-muted-foreground opacity-0 transition-opacity group-hover/ch:opacity-100 focus:opacity-100 hover:text-ink disabled:opacity-50">
                  跳过这章
                </button>
              )}
            </div>
          </li>
        );
      })}
      {allDone && (
        <li className="flex items-center gap-5">
          <PaddleMark size={40} className="rotate-[60deg]" />
          <p className="text-xl font-extrabold">全部通关。板子退休。</p>
        </li>
      )}
      {allSkipped && (
        <li className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-ink/15 bg-white/70 px-4 py-3">
          <div>
            <p className="text-base font-extrabold">所有章节都跳过了</p>
            <p className="text-xs text-muted-foreground">可以点上方任意章节的「恢复这章」，或者直接从第一章重新开始。</p>
          </div>
          <Button variant="paddle" size="sm" onClick={() => resetPlan(plan.id)}>
            <RotateCcw size={14} aria-hidden /> 重新开始
          </Button>
        </li>
      )}
    </ol>
  );
}

function Progress({ days, estimatedDays, cleared, total }: { days: number; estimatedDays?: number; cleared: number; total: number }) {
  const slots = Math.max(estimatedDays ?? 0, days);
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
      {slots > 0 && slots <= 30 && (
        <span aria-hidden className="flex flex-wrap gap-1">
          {Array.from({ length: slots }, (_, i) => <span key={i} className={`h-2 w-2 rounded-full ${i < days ? "bg-paddle" : "bg-ink/10"}`} />)}
        </span>
      )}
      <span>{days ? `已走 ${days} 天` : "刚开始"}{estimatedDays ? ` · 约 ${estimatedDays} 天` : ""}</span>
      {total > 0 && <span className="tabular-nums">关卡 {cleared}/{total}</span>}
    </div>
  );
}
