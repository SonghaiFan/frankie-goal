"use client";
import { Suspense, useEffect, useRef, useState } from "react";
import { Loader2, Plus, Sparkles } from "lucide-react";
import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";
import { useStore } from "@/lib/store";
import { localDate } from "@/lib/goal-data";
import { generatePlan } from "@/features/goals/client";
import {
  Difficulty,
  TaskType,
  type PlanResponse,
  type PlanStep,
} from "@/features/goals/types";
import { AppNavigation } from "@/components/AppNavigation";
import { GoalTree } from "@/components/GoalTree";
import { StepLayer } from "@/components/StepLayer";
import { fetchSplit } from "@/features/goals/day-client";
import { RepeatChip } from "@/components/RepeatChip";
import { ChapterPath, PathPlaceholder } from "@/components/ChapterPath";
import { currentChapter, findPath, prepareGoal, toSteps } from "@/lib/days";
import { canBreakDown } from "@/lib/scheduler";
import { Button } from "@/components/ui/button";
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
    [draft, setDraft] = useState(""),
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
  async function generate() {
    const goal = draft.trim();
    if (!goal || loading) return;
    setError("");
    setLoading(true);
    try {
      const result = await generatePlan(goal, language, setPartial);
      addPlan(prepareGoal(result, useStore.getState().plans, localDate(new Date()), goal));
      setActiveId(result.id);
      setDraft("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "生成失败");
    } finally {
      setPartial(null);
      setLoading(false);
    }
  }
  function manual() {
    if (!draft.trim() || loading) return;
    const id = crypto.randomUUID();
    addPlan(prepareGoal({
      id,
      goal: draft.trim(),
      summary: "",
      motivationalQuote: "",
      createdAt: Date.now(),
      phases: [{ id: crypto.randomUUID(), title: "第一章", description: "", duration: "", steps: [] }],
    }, plans, localDate(new Date())));
    setActiveId(id);
    setDraft("");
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
  return (
    <>
      <AppNavigation />
      <main className="goal-workspace min-h-screen text-ink">
        <div className="mx-auto max-w-6xl px-5 md:px-8 pt-6 pb-24 grid lg:grid-cols-[200px_minmax(0,1fr)] gap-x-16 gap-y-8">
          <aside aria-label="目标" className="lg:sticky lg:top-24 self-start">
            <button
              disabled={loading}
              onClick={() => { setActiveId(null); setError(""); }}
              className={`mb-2 flex items-center gap-2 whitespace-nowrap rounded-lg py-2 text-sm font-semibold ${!activeId ? "text-paddle" : "text-muted-foreground hover:text-ink"}`}
            >
              <Plus size={16} strokeWidth={2.5} /> 新目标
            </button>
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

          <section className="min-w-0">

            {!plan && (
              <form
                onSubmit={(e) => { e.preventDefault(); void generate(); }}
                className="max-w-3xl"
              >
                <label htmlFor="goal" className="block text-3xl md:text-5xl font-extrabold tracking-tight leading-[1.1]">
                  下一个目标，<span className="text-paddle">拍板</span>吧。
                </label>
                <textarea
                  id="goal"
                  autoFocus
                  maxLength={5000}
                  rows={2}
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                      e.preventDefault();
                      void generate();
                    }
                  }}
                  placeholder="三个月内完成作品集，每周五小时"
                  className="mt-8 w-full resize-none border-0 border-b-2 border-ink/15 bg-transparent pb-3 text-xl md:text-2xl font-medium placeholder:text-ink/25 focus:border-ink focus:outline-none focus:ring-0"
                  required
                  disabled={loading}
                />
                <div className={`mt-5 flex flex-wrap items-center gap-3 transition-opacity ${draft.trim() || loading ? "opacity-100" : "opacity-0 pointer-events-none"}`}>
                  <Button variant="paddle" size="lg" disabled={loading || !draft.trim()} type="submit">
                    {loading ? <Loader2 className="animate-spin" /> : <Sparkles />}
                    {loading ? "拆解中" : "AI 拆解"}
                  </Button>
                  <Button variant="ghost" size="lg" type="button" disabled={loading || !draft.trim()} onClick={manual}>
                    手动创建
                  </Button>
                  <button
                    type="button"
                    title="AI 拆解所用语言"
                    aria-label={`拆解语言：${language === "zh" ? "中文" : "English"}`}
                    onClick={() => setLanguage(language === "zh" ? "en" : "zh")}
                    className="ml-auto rounded-md px-2 py-1 text-xs font-semibold text-muted-foreground hover:text-ink"
                  >
                    <span className={language === "zh" ? "text-ink" : ""}>中</span>
                    <span className="mx-1 opacity-40">/</span>
                    <span className={language === "en" ? "text-ink" : ""}>EN</span>
                  </button>
                </div>
              </form>
            )}

            {loading && !partial && <PathPlaceholder />}

            {error && (
              <p role="alert" className="mt-6 text-sm font-medium text-paddle-dark">{error}</p>
            )}

            {plan && (
              <article key={plan.id ?? "draft"} className={`space-y-12 ${drill === "down" ? "drill-down" : drill === "up" ? "drill-up" : "animate-fade-in"}`}>
                <header className="space-y-3">
                  <div className="group flex items-start gap-4">
                    <h1 className="flex-1 text-3xl md:text-5xl font-extrabold tracking-tight leading-[1.1]">{plan.goal}</h1>
                    {saved && !loading && saved.phases.some((p) => p.steps.length) && (
                      <div className="mt-2 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100"><PlanExport plan={saved} language={language} /></div>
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
                        className="mt-1 flex items-center gap-3 border-b border-ink/10 focus-within:border-ink"
                      >
                        <Plus size={16} className="text-muted-foreground shrink-0" />
                        <input aria-label="添加关卡" name="title" required autoComplete="off"
                          placeholder={steps.length ? "再加一个关卡" : "第一个关卡，如「列出作品清单」"}
                          className="flex-1 bg-transparent py-2.5 text-sm placeholder:text-ink/30 focus:outline-none" />
                      </form>
                    }
                  />
                )}
              </article>
            )}
          </section>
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
