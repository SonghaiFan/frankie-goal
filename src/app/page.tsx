"use client";
import { Suspense, useEffect, useRef, useState } from "react";
import { Loader2, Plus } from "lucide-react";
import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";
import { useStore } from "@/lib/store";
import { localDate } from "@/lib/goal-data";
import { generatePlan } from "@/features/goals/client";
import type { GoalBrief } from "@/features/goals/intake";
import {
  Difficulty,
  TaskType,
  type PlanResponse,
  type PlanStep,
} from "@/features/goals/types";
import { AppNavigation } from "@/components/AppNavigation";
import { GoalTrail, GoalTree } from "@/components/GoalTree";
import { GoalIntake } from "@/components/GoalIntake";
import { GoalCoach } from "@/components/GoalCoach";
import { StepLayer } from "@/components/StepLayer";
import { fetchSplit } from "@/features/goals/day-client";
import { RepeatChip } from "@/components/RepeatChip";
import { ChapterPath, PathPlaceholder } from "@/components/ChapterPath";
import { currentChapter, findPath, prepareGoal, toSteps } from "@/lib/days";
import { canBreakDown } from "@/lib/scheduler";
import { toast } from "sonner";
const PlanExport = dynamic(
  () => import("@/features/goals/components/PlanDisplay").then((m) => m.PlanExport),
  { ssr: false, loading: () => null },
);
function Goals() {
  const plans = useStore((s) => s.plans),
    language = useStore((s) => s.language),
    setLanguage = useStore((s) => s.setLanguage),
    addPlan = useStore((s) => s.addPlan),
    deletePlan = useStore((s) => s.deletePlan),
    restore = useStore((s) => s.restore);
  const [mounted, setMounted] = useState(false),
    [activeId, setActiveId] = useState<string | null>(null),
    [loading, setLoading] = useState(false),
    [partial, setPartial] = useState<PlanResponse | null>(null),
    [error, setError] = useState(""),
    // The rabbit hole inside one goal: the chain of checkpoints opened, outermost first.
    [focus, setFocus] = useState<string[]>([]),
    [splitting, setSplitting] = useState<string | null>(null);
  const params = useSearchParams();
  // Direction of travel through the checkpoint tree, for the dig-in / climb-out motion.
  const [drill, setDrill] = useState<"down" | "up" | null>(null);
  const prevDepth = useRef(0);
  useEffect(() => {
    setDrill(focus.length > prevDepth.current ? "down" : focus.length < prevDepth.current ? "up" : null);
    prevDepth.current = focus.length;
  }, [focus.length]);
  useEffect(() => setFocus([]), [activeId]);
  useEffect(() => {
    setMounted(true);
  }, []);
  useEffect(() => {
    if (params.get("goal")) setActiveId(params.get("goal"));
  }, [params]);
  const saved = plans.find((p) => p.id === activeId),
    plan = partial || saved;
  const intake = !plan && !loading;
  async function generate({ goal, context }: GoalBrief) {
    if (!goal || loading) return false;
    setError("");
    setLoading(true);
    try {
      const result = await generatePlan(goal, language, setPartial, context);
      addPlan(prepareGoal(result, useStore.getState().plans, localDate(new Date()), [context, goal].filter(Boolean).join("\n")));
      setActiveId(result.id);
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : "生成失败");
      return false;
    } finally {
      setPartial(null);
      setLoading(false);
    }
  }
  function manual({ goal }: GoalBrief) {
    if (!goal || loading) return;
    const id = crypto.randomUUID();
    addPlan(prepareGoal({
      id,
      goal,
      summary: "",
      motivationalQuote: "",
      createdAt: Date.now(),
      phases: [{ id: crypto.randomUUID(), title: "第一章", description: "", duration: "", steps: [] }],
    }, plans, localDate(new Date())));
    setActiveId(id);
  }
  function addStep(form: FormData) {
    if (!saved) return;
    const raw = String(form.get("title") || "").trim();
    if (!raw) return;
    // "跑步 30分钟" / "写提纲 1小时" → title + duration, so no separate field is needed
    const m = raw.match(/^(.*?)[\s,，·]*(\d+(?:\.\d+)?\s*(?:分钟|min|小时|h))$/i);
    const title = (m?.[1] || raw).trim() || raw;
    if (m && !form.get("duration")) form.set("duration", m[2]);
    const step: PlanStep = {
      id: crypto.randomUUID(),
      title,
      description: String(form.get("description") || ""),
      estimatedDuration: String(form.get("duration") || "待估算"),
      difficulty: Difficulty.Easy,
      type: TaskType.Action,
      isBreakable: true,
    };
    const phases = saved.phases.length
      ? saved.phases
      : [
          {
            id: crypto.randomUUID(),
            title: "第一章",
            description: "",
            duration: "",
            status: "current" as const,
            steps: [],
          },
        ];
    const target = currentChapter({ ...saved, phases })?.id ?? phases[phases.length - 1].id;
    addPlan({
      ...saved,
      phases: phases.map((p) => (p.id === target ? { ...p, steps: [...p.steps, step] } : p)),
    });
  }
  if (!mounted) return null;
  const steps = saved?.phases.flatMap((p) => p.steps) ?? [];
  /** Open a checkpoint: a split one shows its next layer; one still bigger than an hour is split first. */
  async function open(stepId: string) {
    if (!saved || splitting) return;
    const step = findPath(saved, stepId)?.path.at(-1);
    if (!step) return;
    if (!step.children?.length) {
      if (!canBreakDown(step)) return;
      setSplitting(step.id);
      try {
        const drafts = await fetchSplit(saved, step, language);
        useStore.getState().splitStep(saved.id, step.id, toSteps(drafts, localDate(new Date()), findPath(saved, stepId)?.phase.estimatedDays));
      } catch (e) {
        toast.error(e instanceof Error ? e.message : "没拆出来");
        return;
      } finally {
        setSplitting(null);
      }
    }
    setFocus(findPath(useStore.getState().plans.find((p) => p.id === saved.id)!, stepId)?.path.map((s) => s.id) ?? []);
  }
  const chapters = plan?.phases ?? [];
  const current = saved && currentChapter(saved);
  const chapterAt = current ? chapters.findIndex((p) => p.id === current.id) : -1;
  const goalIndex = (
    <aside key="goals" aria-label="目标" className="goal-index">
      <div className="goal-index-head">
        <h2 className="workspace-eyebrow">目标 {plans.length > 0 && <span className="tabular-nums">{plans.length}</span>}</h2>
        <button
          disabled={loading}
          onClick={() => { setActiveId(null); setError(""); }}
          aria-current={!activeId ? "true" : undefined}
          className="goal-new"
        >
          <Plus size={15} strokeWidth={2.75} /> 新目标
        </button>
      </div>
      {!plans.length && (
        <p className="goal-index-empty">聊定的目标会列在这里。已有备份？用右上角的导入。</p>
      )}
      <GoalTree
        plans={plans}
        activeId={activeId}
        disabled={loading}
        onSelect={(id) => { setActiveId(id); setError(""); }}
        onDelete={(p) => {
          const removed = deletePlan(p.id);
          if (removed.plans.some((r) => r.id === activeId)) setActiveId(null);
          const extra = removed.plans.length - 1;
          toast(`已删除「${p.goal}」${extra ? `和 ${extra} 个子拆解` : ""}`, {
            action: { label: "撤销", onClick: () => restore(removed) },
          });
        }}
      />
    </aside>
  );
  const workspace = (
    <section key="workspace" className="goal-main">
      {/* The coach stands beside her conversation; both stay mounted so a draft survives visiting a saved goal. */}
      <div className="intake" hidden={!intake}>
        <div className="coach-portrait"><GoalCoach /></div>
        <GoalIntake visible={intake} error={error} language={language} onLanguage={setLanguage}
          onGenerate={generate} onManual={manual} />
      </div>

      {loading && !partial && <PathPlaceholder />}

      {plan && (
        <article key={plan.id ?? "draft"} className={`goal-sheet ${drill === "down" ? "drill-down" : drill === "up" ? "drill-up" : "animate-fade-in"}`}>
          <header className="goal-sheet-head">
            {saved && <GoalTrail plans={plans} id={saved.id} disabled={loading} onSelect={(id) => { setActiveId(id); setError(""); }} />}
            {chapterAt >= 0 && chapters.length > 1 && (
              <p className="workspace-eyebrow">第 <span className="tabular-nums">{chapterAt + 1}/{chapters.length}</span> 章 · {chapters[chapterAt].title}</p>
            )}
            <div className="group flex items-start gap-4">
              <h1 className="display-title min-w-0 flex-1">{plan.goal}</h1>
              {saved && !loading && saved.phases.some((p) => p.steps.length) && (
                <div className="mt-1 opacity-100 transition-opacity lg:opacity-0 lg:group-hover:opacity-100 lg:focus-within:opacity-100"><PlanExport plan={saved} language={language} /></div>
              )}
            </div>
          </header>

          {loading || !saved ? (
            // Same shape as the finished goal, so nothing jumps when it lands.
            <ChapterPath preview disabled onBreakdown={() => {}} plan={{
              ...plan,
              phases: (plan.phases ?? []).map((p, i) => ({ ...p, steps: p.steps ?? [], status: i === 0 ? "current" as const : "locked" as const })),
            }} />
          ) : focus.length ? (
            <StepLayer key={focus.at(-1)} plan={saved} stepId={focus.at(-1)!} splitting={splitting}
              onOpen={(id) => void open(id)}
              onClimb={(depth) => setFocus(depth < 0 ? [] : focus.slice(0, depth + 1))} />
          ) : (
            <ChapterPath
              plan={saved}
              disabled={loading}
              stepAction={(step) => <>
                <RepeatChip plan={saved} step={step} />
                {splitting === step.id && <Loader2 size={14} className="animate-spin text-paddle" />}
              </>}
              onBreakdown={(stepId) => void open(stepId)}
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
          )}
        </article>
      )}
    </section>
  );
  return (
    <>
      <AppNavigation />
      <main className="goal-workspace text-ink" data-intake={intake ? "" : undefined}>
        {/* The conversation comes first when it is the task; the index keeps its rail on wide screens either way. */}
        <div className="goal-board app-frame app-grid">
          {intake ? [workspace, goalIndex] : [goalIndex, workspace]}
        </div>
      </main>
    </>
  );
}

export default function Page() {
  return (
    <Suspense fallback={null}>
      <Goals />
    </Suspense>
  );
}
