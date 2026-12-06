"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, ChevronDown, CornerDownRight, Loader2, Lock } from "lucide-react";
import { toast } from "sonner";
import type { PlanPhase, PlanResponse, PlanStep } from "@/features/goals/types";
import { fetchChapter } from "@/features/goals/day-client";
import { useStore } from "@/lib/store";
import { localDate } from "@/lib/goal-data";
import { addDays, describeRule } from "@/lib/scheduler";
import {
  activeRepeats, isCleared, leavesOf, stepInPlan, chapterCleared, chapterProgress, checkpoints, currentChapter, dayItems, inPlan, isHabit, needsPlanning, toSteps,
} from "@/lib/days";
import { ask } from "@/lib/ask";
import { CopyTaskPrompt } from "./CopyTaskPrompt";
import PlanStepItem from "@/features/goals/components/PlanStepItem";
import { DayList } from "./DayList";
import { AutoDay } from "./AutoDay";
import { PaddleMark, usePaddle } from "./Paddle";
import { Button } from "./ui/button";

/** Pass, "not yet" and skip, including detailing the chapter that opens next. */
export function useChapterActions(plan: PlanResponse) {
  const close = useStore((s) => s.closeChapter), add = useStore((s) => s.addCheckpoints), language = useStore((s) => s.language);
  const [busy, setBusy] = useState<string | null>(null);
  async function detail(phaseId: string, mode: "open" | "extend") {
    const state = useStore.getState();
    const fresh = state.plans.find((p) => p.id === plan.id);
    const phase = fresh?.phases.find((p) => p.id === phaseId);
    if (!fresh || !phase || (mode === "open" && phase.steps.length)) return;
    setBusy(mode === "open" ? `在展开「${phase.title}」` : "在补关卡");
    try {
      const drafts = await fetchChapter(fresh, phase, mode, state.tasks, language);
      add(plan.id, phaseId, toSteps(drafts, localDate(new Date()), phase.estimatedDays));
    } catch (e) {
      toast.error(`${(e as Error).message}。可以手动加关卡。`);
    } finally {
      setBusy(null);
    }
  }
  return {
    busy,
    pass: async (phase: PlanPhase) => { const next = close(plan.id, phase.id, "done"); if (next) await detail(next, "open"); },
    notYet: (phase: PlanPhase) => detail(phase.id, "extend"),
    skip: async (phase: PlanPhase) => {
      if (!(await ask(`跳过「${phase.title}」？`, "跳过"))) return;
      const next = close(plan.id, phase.id, "skipped");
      if (next) await detail(next, "open");
    },
  };
}

/**
 * One goal in the plan: today's list (made by itself), then — once it is all checked — tomorrow's, already made.
 * The pass check takes over when every checkpoint of the chapter is cleared.
 */
export function GoalDay({ plan }: { plan: PlanResponse }) {
  const tasks = useStore((s) => s.tasks);
  const actions = useChapterActions(plan);
  const paddle = usePaddle();
  const today = localDate(new Date()), tomorrow = addDays(today, 1);
  const chapter = currentChapter(plan);
  const items = dayItems(tasks, today, plan.id);
  const allDone = items.length > 0 && items.every((t) => t.done || t.skipped);
  const tomorrowItems = dayItems(tasks, tomorrow, plan.id);

  let next: React.ReactNode = null;
  if (actions.busy) next = <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 size={14} className="animate-spin" />{actions.busy}</p>;
  else if (chapter && chapterCleared(chapter)) next = (
    <div className="relative space-y-3">
      {paddle.overlay}
      <p className="text-xs font-bold uppercase tracking-widest text-paddle">通关检测</p>
      <p className="text-xl font-extrabold tracking-tight">{chapter.outcome ? `${chapter.outcome.replace(/[。.]$/, "")}了吗？` : `「${chapter.title}」拿下了吗？`}</p>
      <div className="flex gap-2">
        <Button variant="paddle" onClick={() => { paddle.play("stamp", "通关。板子给你鼓个掌。"); void actions.pass(chapter); }}>通关</Button>
        <Button variant="ghost" onClick={() => void actions.notYet(chapter)}>再练几天</Button>
      </div>
    </div>
  );
  else if (needsPlanning(plan, tasks, today)) next = <AutoDay key={`${today}:${chapter?.id}`} plan={plan} date={today} />;
  else if (allDone && needsPlanning(plan, tasks, tomorrow)) next = <AutoDay key={`${tomorrow}:${chapter?.id}`} plan={plan} date={tomorrow} label="明天" />;
  else if (allDone && tomorrowItems.length) next = (
    <section aria-label="明天" className="space-y-1">
      <h3 className="flex items-baseline gap-3 text-sm font-bold">明天 <span className="font-normal text-muted-foreground">{tomorrowItems.length} 项，已经排好</span></h3>
      <DayList date={tomorrow} planId={plan.id} readOnly />
    </section>
  );

  return (
    <div className="space-y-6">
      {items.length > 0 && (
        <div className="space-y-1">
          <p aria-live="polite" className="text-xs text-muted-foreground">今日完成 {items.filter(t => t.done && !t.skipped).length}/{items.filter(t => !t.skipped).length}</p>
          <DayList date={today} planId={plan.id} />
        </div>
      )}
      {next}
      <UpcomingRepeats plan={plan} />
      {chapter && items.length > 0 && <Checkpoints plan={plan} chapter={chapter} />}
    </div>
  );
}

/** The goal page is an overview; this is its one door into the plan. */
function PlanLink({ plan, chapter }: { plan: PlanResponse; chapter: PlanPhase }) {
  const tasks = useStore((s) => s.tasks), schedule = useStore((s) => s.schedulePlan);
  const router = useRouter();
  if (inPlan(plan, tasks))
    return (
      <Link href="/plan" className="inline-block text-sm font-semibold text-muted-foreground hover:text-ink">
        {chapterCleared(chapter) ? "关卡都拿下了，去计划里通关 →" : "已在计划里 →"}
      </Link>
    );
  if (!plan.phases.some((p) => p.steps.length)) return null;
  return (
    <Button variant="paddle" onClick={() => { schedule(plan.id); router.push("/plan"); }}>排进计划</Button>
  );
}

/**
 * The chapter's checkpoints, cleared here (the goal page only shows them).
 * Items marked by the AI clear their checkpoint when checked; this is for the rest.
 */
function Checkpoints({ plan, chapter }: { plan: PlanResponse; chapter: PlanPhase }) {
  const setDone = useStore((s) => s.setStepDone);
  const paddle = usePaddle();
  const list = checkpoints(chapter);
  if (!list.length) return null;
  return (
    <details className="group/cp relative">
      {paddle.overlay}
      <summary className="flex cursor-pointer list-none items-center gap-2 text-xs font-semibold text-muted-foreground hover:text-ink">
        本章关卡 <span className="tabular-nums">{list.filter(isCleared).length}/{list.length}</span>
        <ChevronDown size={12} className="transition-transform group-open/cp:rotate-180" />
        <span className="font-normal opacity-0 group-open/cp:opacity-100">拿下了就点一下</span>
      </summary>
      <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm">
        {list.map((s) => (
          <li key={s.id}>
            <button type="button" aria-pressed={isCleared(s)}
              onClick={() => { setDone(plan.id, s.id, !isCleared(s)); if (!isCleared(s)) paddle.play("stamp"); }}
              className={`inline-flex items-center gap-1.5 ${isCleared(s) ? "text-muted-foreground line-through" : "hover:text-paddle"}`}>
              <span className={`grid h-4 w-4 place-items-center rounded-full border ${isCleared(s) ? "border-ink bg-ink text-paper" : "border-ink/30"}`}>
                {isCleared(s) && <Check size={10} strokeWidth={3} />}
              </span>
              {s.title}
            </button>
          </li>
        ))}
      </ul>
    </details>
  );
}

/** Repeats that are not on today's list: progress and when they come up next. */
function UpcomingRepeats({ plan }: { plan: PlanResponse }) {
  const tasks = useStore((s) => s.tasks);
  const today = localDate(new Date());
  // Due today means it is on today's list (or its draft); only the rest are shown here.
  const later = activeRepeats(plan, tasks, today).filter((r) => !r.today && r.next !== today);
  if (!later.length) return null;
  const short = (d?: string) => (!d ? "" : d === addDays(today, 1) ? "明天" : d.slice(5).replace("-", "/"));
  return (
    <ul aria-label="其他重复" className="space-y-1 text-sm text-muted-foreground">
      {later.map((r) => (
        <li key={r.step.id} className="flex items-center gap-2">
          <span className="text-paddle">↻</span>
          <span className="text-ink/70">{r.step.title}</span>
          <span className="tabular-nums">{r.done}/{r.target}</span>
          <span>· {describeRule(r.step.recurrence!).split(" · ")[0]}{r.next ? ` · 下次 ${short(r.next)}` : ""}</span>
        </li>
      ))}
    </ul>
  );
}

const dot = "grid shrink-0 place-items-center rounded-full";

/** A split step shows how many of its leaves are cleared: the way into the next layer. */
export function splitProgress(step: PlanStep) {
  if (!step.children?.length) return undefined;
  const leaves = leavesOf(step);
  return { steps: leaves.length, done: leaves.filter(isCleared).length };
}

function plannedLabel(at: { date: string; done: boolean } | undefined, today: string) {
  if (!at) return undefined;
  const label = at.date === today ? "今天" : at.date === addDays(today, 1) ? "明天" : at.date.slice(5).replace("-", "/");
  return { label, done: at.done };
}

/**
 * A goal as a path of chapters. Done chapters are stamped, the current one is big and red and open,
 * locked ones are greyed with a lock. Only the current chapter shows its checkpoints and today's list.
 */
export function ChapterPath({
  plan, disabled, onBreakdown, childOf, stepAction, addStep, preview,
}: {
  plan: PlanResponse;
  disabled?: boolean;
  /** While the AI is still writing: the same path, without actions. */
  preview?: boolean;
  onBreakdown: (stepId: string) => void;
  childOf?: (stepId: string) => { steps: number; done: number } | undefined;
  stepAction?: (step: PlanStep) => React.ReactNode;
  addStep?: React.ReactNode;
}) {
  const tasks = useStore((s) => s.tasks), language = useStore((s) => s.language);
  const today = localDate(new Date());
  const actions = useChapterActions(plan);
  const [peek, setPeek] = useState<string | null>(null);
  const chapters = plan.phases;
  const allDone = chapters.length > 0 && chapters.every((p) => p.status === "done" || p.status === "skipped");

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
                <div className="mt-4 space-y-8">
                  <div className="space-y-4">
                    {!preview && <Progress {...progress} />}
                    {!preview && <PlanLink plan={plan} chapter={phase} />}
                  </div>
                  <section aria-label="关卡">
                    <ol>
                      {phase.steps.map((step, k) => {
                        const habit = isHabit(step);
                        return (
                          <PlanStepItem key={step.id || `step-${k}`} step={step} language={language} disabled={disabled}
                            planned={plannedLabel(stepInPlan(plan, step, tasks, today), today)}
                            onBreakdown={onBreakdown} child={childOf?.(step.id) ?? splitProgress(step)}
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
                      })}
                    </ol>
                    {preview ? <SkeletonRows /> : addStep}
                  </section>
                  {!preview && (
                    <button type="button" onClick={() => void actions.skip(phase)} className="block text-xs text-muted-foreground hover:text-ink">
                      <CornerDownRight size={12} className="mr-1 inline" />跳过这章
                    </button>
                  )}
                </div>
              )}

              {!current && open && (
                <ol className="mt-3 space-y-1 text-sm text-muted-foreground">
                  {phase.steps.map((s) => <li key={s.id} className={isCleared(s) ? "line-through" : ""}>{s.title}</li>)}
                </ol>
              )}
              {status === "locked" && !preview && (
                <button type="button" onClick={() => void actions.skip(phase)}
                  className="mt-1 text-xs text-muted-foreground opacity-0 transition-opacity group-hover/ch:opacity-100 focus:opacity-100 hover:text-ink">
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
    </ol>
  );
}

function SkeletonRows() {
  return (
    <div className="space-y-2 py-3 animate-pulse" aria-hidden>
      <div className="h-4 w-2/3 rounded bg-ink/10" />
      <div className="h-3 w-1/2 rounded bg-ink/5" />
    </div>
  );
}

/** Before the first words arrive: the shape of what is coming, and what the AI is doing. */
export function PathPlaceholder() {
  const lines = ["在想分几章走", "在定每章的通关标准", "在拆第一章的关卡"];
  const [i, setI] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => setI((n) => Math.min(n + 1, lines.length - 1)), 4000);
    return () => window.clearInterval(id);
  }, [lines.length]);
  return (
    <div role="status" className="mt-12 space-y-6">
      <p className="flex items-center gap-2 text-sm font-semibold text-paddle"><Loader2 size={14} className="animate-spin" />{lines[i]}…</p>
      <ol aria-hidden className="space-y-6 animate-pulse">
        {[0, 1, 2].map((n) => (
          <li key={n} className="flex items-center gap-5">
            <span className={`h-8 w-8 rounded-full ${n ? "border-2 border-dashed border-ink/15" : "bg-paddle/30"}`} />
            <span className="h-4 rounded bg-ink/10" style={{ width: `${40 - n * 8}%` }} />
          </li>
        ))}
      </ol>
    </div>
  );
}

function Progress({ days, estimatedDays, cleared, total }: { days: number; estimatedDays?: number; cleared: number; total: number }) {
  const slots = Math.max(estimatedDays ?? 0, days);
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
      {slots > 0 && slots <= 30 && (
        <span aria-hidden className="flex gap-1">
          {Array.from({ length: slots }, (_, i) => <span key={i} className={`h-2 w-2 rounded-full ${i < days ? "bg-paddle" : "bg-ink/10"}`} />)}
        </span>
      )}
      <span>{days ? `已走 ${days} 天` : "刚开始"}{estimatedDays ? ` · 约 ${estimatedDays} 天` : ""}</span>
      {total > 0 && <span className="tabular-nums">关卡 {cleared}/{total}</span>}
    </div>
  );
}
