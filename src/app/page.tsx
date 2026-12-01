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
import { NextAction } from "@/components/NextAction";
import { GoalTree, GoalTrail, ancestorsOf } from "@/components/GoalTree";
import { StepSchedule } from "@/components/StepSchedule";
import { SlipNotice } from "@/components/SlipNotice";
import { nextAction } from "@/lib/next-action";
import { DailyPlanBuilder } from "@/components/DailyPlanBuilder";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
const PlanExport = dynamic(
  () => import("@/features/goals/components/PlanDisplay").then((m) => m.PlanExport),
  { ssr: false, loading: () => null },
);
const PlanDisplay = dynamic(
  () => import("@/features/goals/components/PlanDisplay"),
  { ssr: false, loading: () => null },
);
function Goals() {
  const plans = useStore((s) => s.plans),
    tasks = useStore((s) => s.tasks),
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
    [decomposing, setDecomposing] = useState<string | null>(null),
    // A goal the AI just broke down: its plan preview starts without asking.
    [autoPlan, setAutoPlan] = useState<string | null>(null);
  const params = useSearchParams();
  // Direction of travel through the goal tree, for the dig-in / climb-out motion.
  const [drill, setDrill] = useState<"down" | "up" | null>(null);
  const prevId = useRef<string | null>(null);
  useEffect(() => {
    const prev = prevId.current;
    prevId.current = activeId;
    if (!prev || !activeId) return setDrill(null);
    const depth = (id: string) => ancestorsOf(plans, id).length;
    const d = depth(activeId) - depth(prev);
    setDrill(d > 0 ? "down" : d < 0 ? "up" : null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeId]);
  useEffect(() => {
    setMounted(true);
  }, []);
  useEffect(() => {
    if (params.get("goal")) setActiveId(params.get("goal"));
  }, [params]);
  const saved = plans.find((p) => p.id === activeId),
    plan = partial || saved;
  async function generate(step?: PlanStep) {
    const goal = step?.title || draft.trim();
    if (!goal || loading) return;
    setError("");
    setLoading(true);
    setDecomposing(step?.title || null);
    const parent = step ? saved : undefined;
    try {
      const result = await generatePlan(
        goal,
        language,
        setPartial,
        parent && step
          ? {
              parentContext: parent.goal,
              parentTaskContext: {
                duration: step.estimatedDuration,
                description: step.description,
                isRecurring: parent.phases.some(
                  (p) => p.isRecurring && p.steps.some((s) => s.id === step.id),
                ),
              },
            }
          : undefined,
      );
      if (parent && step) { result.parentId = parent.id; result.parentStepId = step.id; }
      addPlan(result);
      setAutoPlan(result.id);
      setActiveId(result.id);
      setDraft("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "生成失败");
    } finally {
      setPartial(null);
      setLoading(false);
      setDecomposing(null);
    }
  }
  function manual() {
    if (!draft.trim() || loading) return;
    const id = crypto.randomUUID();
    addPlan({
      id,
      goal: draft.trim(),
      summary: "",
      motivationalQuote: "",
      createdAt: Date.now(),
      phases: [
        {
          id: crypto.randomUUID(),
          title: "行动计划",
          description: "",
          duration: "",
          isRecurring: false,
          steps: [],
        },
      ],
    });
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
            title: "行动计划",
            description: "",
            duration: "",
            isRecurring: false,
            steps: [],
          },
        ];
    addPlan({
      ...saved,
      phases: phases.map((p, i) =>
        i === phases.length - 1 ? { ...p, steps: [...p.steps, step] } : p,
      ),
    });
  }
  if (!mounted) return null;
  const steps = saved?.phases.flatMap((p) => p.steps) ?? [];
  const parent = saved?.parentId ? plans.find((p) => p.id === saved.parentId) : undefined;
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
            {!plan && <div className="mb-16 space-y-4 empty:hidden empty:mb-0"><SlipNotice />{nextAction(tasks, localDate(new Date())) && <NextAction />}</div>}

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

            {error && (
              <p role="alert" className="mt-6 text-sm font-medium text-paddle-dark">{error}</p>
            )}

            {plan && (
              <article key={plan.id ?? "draft"} className={`space-y-12 ${drill === "down" ? "drill-down" : drill === "up" ? "drill-up" : "animate-fade-in"}`}>
                <header className="space-y-3">
                  {saved && <GoalTrail plans={plans} id={saved.id} disabled={loading} onSelect={setActiveId} />}
                  <div className="group flex items-start gap-4">
                    <h1 className="flex-1 text-3xl md:text-5xl font-extrabold tracking-tight leading-[1.1]">{plan.goal}</h1>
                    {saved && !loading && saved.phases.some((p) => p.steps.length) && (
                      <div className="mt-2 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100"><PlanExport plan={saved} language={language} /></div>
                    )}
                  </div>
                  {saved?.parentId && !loading && !saved.parentStepId && (
                    <select aria-label="关联上层步骤" value=""
                      onChange={(e) => addPlan({ ...saved, parentStepId: e.target.value || undefined })}
                      className="rounded-lg border border-dashed border-ink/30 bg-transparent px-2 py-1 text-sm">
                      <option value="">关联到上层的哪一步？</option>
                      {parent?.phases.flatMap((p) => p.steps).map((step) => (
                        <option key={step.id} value={step.id} disabled={plans.some((p) => p.id !== saved.id && p.parentId === saved.parentId && p.parentStepId === step.id)}>{step.title}</option>
                      ))}
                    </select>
                  )}
                </header>

                <PlanDisplay
                  plan={plan}
                  language={language}
                  isStreaming={loading}
                  isDecomposing={Boolean(decomposing)}
                  decomposingTask={decomposing}
                  childOf={(stepId) => {
                    const child = plans.find((p) => p.parentId === saved?.id && p.parentStepId === stepId);
                    if (!child) return undefined;
                    const ids = child.phases.flatMap((p) => p.steps.map((s) => s.id));
                    return { steps: ids.length, done: ids.filter((id) => tasks.some((t) => t.planId === child.id && t.stepId === id && t.done)).length };
                  }}
                  stepAction={(step) => {
                    if (!saved || loading) return null;
                    const phase = saved.phases.find((p) => p.steps.some((s) => s.id === step.id));
                    return phase ? <StepSchedule plan={saved} phase={phase} step={step} /> : null;
                  }}
                  onBreakdown={(stepId) => {
                    const step = steps.find((s) => s.id === stepId);
                    const child = plans.find((p) => p.parentId === saved?.id && p.parentStepId === stepId);
                    if (child && !loading) setActiveId(child.id);
                    else if (step && !loading) void generate(step);
                  }}
                />

                {!loading && saved && (
                  <form
                    onSubmit={(e) => { e.preventDefault(); addStep(new FormData(e.currentTarget)); e.currentTarget.reset(); }}
                    className="-mt-10 flex items-center gap-3 border-b border-ink/10 focus-within:border-ink"
                  >
                    <Plus size={18} className="text-muted-foreground shrink-0" />
                    <input
                      aria-label="添加行动"
                      name="title"
                      required
                      autoComplete="off"
                      placeholder={steps.length ? "再加一个行动，如「跑步 30分钟」" : "第一个行动，如「列出作品清单 30分钟」"}
                      className="flex-1 bg-transparent py-3 text-base placeholder:text-ink/30 focus:outline-none"
                    />
                    <span className="hidden sm:block text-xs text-muted-foreground">↵</span>
                  </form>
                )}

                {!loading && saved && <DailyPlanBuilder key={saved.id} plan={saved} autoStart={autoPlan === saved.id} onAutoStarted={() => setAutoPlan(null)} />}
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
