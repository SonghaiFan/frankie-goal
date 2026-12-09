"use client";
import { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Loader2, MessageCircle, MessageCircleQuestion, Plus, Repeat, RotateCcw } from "lucide-react";
import dynamic from "next/dynamic";
import { useStore } from "@/lib/store";
import { Difficulty, TaskType, type PlanStep } from "@/features/goals/types";
import { ChapterPath } from "@/components/ChapterPath";
import { ConversationList } from "@/components/ConversationList";
import { HistoryDetails } from "@/components/History";
import { TodayBoard } from "@/components/TodayBoard";
import { Button } from "@/components/ui/button";
import { PlanStats } from "@/features/goals/components/PlanStats";
import { chapterCleared, currentChapter, findPath, inPlan, planStatus } from "@/lib/days";
import { canBreakDown, describeRule, habitProgress, seriesKey, stepKind } from "@/lib/scheduler";
import { explainGoal } from "@/lib/coach-remark";
import { goalFocus, useCoachRoute } from "@/lib/coach-route";
import { splitJobKey, splitStepAsync, useJobs } from "@/lib/jobs";

const PlanExport = dynamic(
  () => import("@/features/goals/components/PlanDisplay").then((m) => m.PlanExport),
  { ssr: false, loading: () => null },
);

function Workspace() {
  const language = useStore((s) => s.language);
  const addPlan = useStore((s) => s.addPlan);
  const tasks = useStore((s) => s.tasks);
  const schedulePlan = useStore((s) => s.schedulePlan);
  const resetPlan = useStore((s) => s.resetPlan);
  const router = useRouter();
  const { screen, mode, plan: saved, coachHref } = useCoachRoute();
  const title = useRef<HTMLHeadingElement>(null);
  const activeId = saved?.id ?? null;
  const [mounted, setMounted] = useState(false);
  const [focus, setFocus] = useState<string[]>([]);
  const activeJobs = useJobs((s) => s.active);
  const failedJobs = useJobs((s) => s.failed);

  useEffect(() => { setFocus([]); }, [activeId]);
  useEffect(() => { setMounted(true); }, []);

  useEffect(() => {
    if (!mounted || screen !== "goal" || !activeId || goalFocus.id !== activeId) return;
    goalFocus.id = undefined;
    window.scrollTo({ top: 0 });
    title.current?.focus({ preventScroll: true });
  }, [mounted, screen, activeId]);

  if (!mounted) return null;

  // Screen 1: Today (one focus: do today's tasks)
  if (screen === "today") {
    return (
      <main className="focus-workspace app-frame">
        <TodayBoard />
      </main>
    );
  }

  // Screen 2: My Goals (one focus: manage goals & drafts)
  if (screen === "goals") {
    return (
      <main className="focus-workspace app-frame">
        <ConversationList />
      </main>
    );
  }

  // Screen 3 & 4: Welcome / Full-screen Chat (CoachWidget owns the viewport)
  if (screen !== "goal" || !saved) return null;

  const scheduled = inPlan(saved, tasks);
  const hasSteps = saved.phases.some((p) => p.steps.length > 0);
  const steps = saved.phases.flatMap((p) => p.steps);
  const chapters = saved.phases;
  const current = currentChapter(saved);
  const chapterAt = current ? chapters.findIndex((p) => p.id === current.id) : -1;
  const status = planStatus(saved, tasks);
  const allDone = status === "done";
  const allSkipped = status === "skipped";

  function addStep(form: FormData) {
    if (!saved) return;
    const raw = String(form.get("title") || "").trim();
    if (!raw) return;
    const m = raw.match(/^(.*?)[\s,，·]*(\d+(?:\.\d+)?\s*(?:分钟|min|小时|h))$/i);
    const stepTitle = (m?.[1] || raw).trim() || raw;
    if (m && !form.get("duration")) form.set("duration", m[2]);
    const step: PlanStep = {
      id: crypto.randomUUID(),
      title: stepTitle,
      description: String(form.get("description") || ""),
      estimatedDuration: String(form.get("duration") || "待估算"),
      difficulty: Difficulty.Easy,
      type: TaskType.Action,
      isBreakable: true,
    };
    const phases = saved.phases.length
      ? saved.phases
      : [{ id: crypto.randomUUID(), title: "第一章", description: "", duration: "", status: "current" as const, steps: [] }];
    const target = currentChapter({ ...saved, phases })?.id ?? phases[phases.length - 1].id;
    addPlan({
      ...saved,
      phases: phases.map((p) => (p.id === target ? { ...p, steps: [...p.steps, step] } : p)),
    });
  }

  const isSplitting = (stepId: string) => Boolean(saved && activeJobs[splitJobKey(saved.id, stepId)]);
  const splitFailed = (stepId: string) => Boolean(saved && failedJobs[splitJobKey(saved.id, stepId)]);

  function toggle(stepId: string) {
    if (!saved) return;
    const where = findPath(saved, stepId);
    if (!where) return;
    const path = where.path.map((s) => s.id);
    if (focus.includes(stepId)) {
      setFocus(path.slice(0, -1));
      return;
    }
    const step = where.path.at(-1)!;
    if (!step.children?.length && !canBreakDown(step)) return;
    setFocus(path);
    if (!step.children?.length) void splitStepAsync(saved.id, step.id).catch(() => {});
  }

  function stepStatus(step: PlanStep) {
    if (step.children?.length || !saved) return null;
    const busy = isSplitting(step.id);
    const failed = splitFailed(step.id);
    if (!busy && !failed) return null;
    return <>
      {busy && (
        <p role="status" className="flex items-center gap-2 py-2 text-sm text-paddle"><Loader2 size={14} className="animate-spin" /> 在拆成一小时以内的小关卡…</p>
      )}
      {failed && !busy && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2 text-sm">
          <button type="button" onClick={() => void splitStepAsync(saved.id, step.id).catch(() => {})} className="inline-flex items-center gap-1 font-semibold text-paddle hover:text-ink">
            <RotateCcw size={13} /> 重试
          </button>
        </div>
      )}
    </>;
  }

  function openCoach() {
    window.history.replaceState(null, "", coachHref("float"));
  }

  function startNow() {
    if (!saved) return;
    schedulePlan(saved.id);
    router.push("/?tab=today");
  }

  return (
    <main className="goal-workspace text-ink">
      <div className="goal-single app-frame">
        <article key={saved.id} className="goal-sheet animate-fade-in">
          <header className="goal-sheet-head">
            <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-muted-foreground">
              <span className="goals-hub-badge" data-kind={allDone ? "ready" : allSkipped ? "chat" : scheduled ? "active" : "ready"}>
                {allDone ? "已通关" : allSkipped ? "已全部跳过" : scheduled ? "进行中" : "待开始"}
              </span>
              {chapterAt >= 0 && (
                <span className="tabular-nums">
                  第 {chapterAt + 1}{chapters.length > 1 && `/${chapters.length}`} 章 · {chapters[chapterAt].title}
                </span>
              )}
            </div>

            <div className="group flex items-start gap-4">
              <h1 ref={title} tabIndex={-1} className="display-title min-w-0 flex-1">{saved.goal}</h1>
              {hasSteps && (
                <div className="mt-1 opacity-100 transition-opacity lg:opacity-0 lg:group-hover:opacity-100 lg:focus-within:opacity-100">
                  <PlanExport plan={saved} language={language} />
                </div>
              )}
            </div>

            {/* One clear primary action bar */}
            {!scheduled && hasSteps ? (
              <div className="goal-cta-bar">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold text-ink">路线已拆好，确认后就排进「今天」</p>
                  <p className="text-xs text-muted-foreground">可以先看看下面关卡，想调整随时找教练聊。</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Button variant="paddle" onClick={startNow}>
                    开始执行 <ArrowRight size={15} aria-hidden />
                  </Button>
                  <Button variant="ghost" onClick={openCoach}>
                    <MessageCircle size={15} aria-hidden /> 让教练调整
                  </Button>
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-3 pt-1">
                {allSkipped ? (
                  <Button variant="paddle" size="sm" onClick={() => resetPlan(saved.id)}>
                    <RotateCcw size={14} aria-hidden /> 重新开始
                  </Button>
                ) : scheduled && !allDone ? (
                  <Link href="/?tab=today" className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-paddle px-4 text-sm font-bold text-white hover:bg-ink">
                    {current && chapterCleared(current) ? "去「今天」通关" : "去做今天的任务"} <ArrowRight size={14} aria-hidden />
                  </Link>
                ) : null}
                <Button variant="ghost" size="sm" onClick={openCoach}>
                  <MessageCircle size={14} aria-hidden /> 找教练聊聊
                </Button>
                {saved.summary.trim() && (
                  <button
                    type="button"
                    className="goal-why"
                    onClick={() => {
                      if (mode === "closed") openCoach();
                      explainGoal(saved, language);
                    }}
                  >
                    <MessageCircleQuestion size={15} aria-hidden /> {language === "en" ? "Why this path?" : "为什么这样拆？"}
                  </button>
                )}
              </div>
            )}

            <PlanStats plan={saved} language={language} />
          </header>

          <ChapterPath
            plan={saved}
            expanded={focus}
            stepStatus={stepStatus}
            stepAction={(step) => {
              const rule = stepKind(step) === "habit" ? step.recurrence : undefined;
              const p = rule ? habitProgress(rule, tasks, seriesKey(saved.id, step.id)) : null;
              return <>
                {rule && p && (
                  <span title={describeRule(rule)} className="inline-flex items-center gap-1 rounded-md bg-ink/5 px-2 py-1 text-xs font-semibold tabular-nums">
                    <Repeat size={13} className="text-paddle" /> {p.done}/{p.target}
                  </span>
                )}
                {isSplitting(step.id) && <Loader2 size={14} className="animate-spin text-paddle" />}
              </>;
            }}
            onBreakdown={toggle}
            addStep={
              <form
                onSubmit={(e) => { e.preventDefault(); addStep(new FormData(e.currentTarget)); e.currentTarget.reset(); }}
                className="add-step"
              >
                <Plus size={16} className="text-paddle shrink-0" />
                <input aria-label="添加关卡" name="title" required autoComplete="off"
                  placeholder={steps.length ? "再加一个关卡" : "第一个关卡，如「列出作品清单」"}
                  className="flex-1 bg-transparent py-3 text-sm placeholder:text-ink/35 focus:outline-none" />
              </form>
            }
          />

          <HistoryDetails planId={saved.id} className="plan-history mt-10" />
        </article>
      </div>
    </main>
  );
}

export default function Page() {
  return (
    <Suspense fallback={null}>
      <Workspace />
    </Suspense>
  );
}
