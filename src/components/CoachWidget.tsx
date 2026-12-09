"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { CheckSquare, ChevronDown, MessageCircle, Minimize2, Plus, Target, X } from "lucide-react";
import { generatePlan } from "@/features/goals/client";
import type { CoachNavigate, CoachPageContext, GoalBrief } from "@/features/goals/intake";
import type { PlanResponse } from "@/features/goals/types";
import { goalFocus, rememberGoal, useCoachRoute, type CoachMode } from "@/lib/coach-route";
import { coachSay } from "@/lib/coach-feedback";
import { dayItems, findPath, inPlan, planStatus, prepareGoal } from "@/lib/days";
import { localDate } from "@/lib/goal-data";
import { useStore } from "@/lib/store";
import { GoalCoach } from "./GoalCoach";
import { GoalIntake } from "./GoalIntake";
import { CoachAnnouncer, CoachNotice } from "./CoachFeedback";
import { draftTitle } from "./ConversationList";
import { DataControls } from "./DataControls";

export function CoachWidget() {
  const { screen, mode, hasAny, hasScheduled, plan, thread, draftThreads, taskId, coachHref, createThread } = useCoachRoute();
  const open = mode !== "closed";
  const searchParams = useSearchParams();
  const taskParam = searchParams.get("task");
  const chatParam = searchParams.get("chat");
  const language = useStore((state) => state.language);
  const setLanguage = useStore((state) => state.setLanguage);
  const plans = useStore((state) => state.plans);
  const tasks = useStore((state) => state.tasks);
  const task = tasks.find((item) => item.id === taskId);
  const today = localDate(new Date());
  const scheduledIds = new Set(plans.filter((p) => inPlan(p, tasks)).map((p) => p.id));
  const todayLeft = dayItems(tasks, today).filter((t) => scheduledIds.has(t.planId) && !t.done && !t.skipped).length;
  const [mounted, setMounted] = useState(false);
  const [mobile, setMobile] = useState(false);
  const [generating, setGenerating] = useState<string[]>([]);
  const [streaming, setStreaming] = useState<Record<string, PlanResponse>>({});
  const widget = useRef<HTMLDivElement>(null);
  const stack = useRef<HTMLDivElement>(null);
  const launcher = useRef<HTMLButtonElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const focusNext = useRef<"launcher" | "heading">();
  const router = useRouter();

  useLayoutEffect(() => setMounted(true), []);

  useEffect(() => {
    const query = matchMedia("(max-width: 639px), ((max-height: 519px) and (pointer: coarse))");
    const sync = () => setMobile(query.matches);
    sync();
    query.addEventListener("change", sync);
    return () => query.removeEventListener("change", sync);
  }, []);

  useEffect(() => { if (plan) rememberGoal(plan.id); }, [plan?.id]);

  // Once a fresh draft on welcome or chat=new is sent, give it its own chat address.
  const isFreshComposer = screen === "welcome" || chatParam === "new";
  const sent = Boolean(isFreshComposer && thread?.messages.length);
  useLayoutEffect(() => {
    if (sent && thread) {
      window.history.pushState(null, "", `/?chat=${encodeURIComponent(thread.id)}`);
      useStore.setState({ openingThreadId: undefined });
    }
  }, [thread?.id, sent]);

  useLayoutEffect(() => {
    if (mode === "float" && taskParam) heading.current?.focus({ preventScroll: true });
  }, [mounted, mode, taskParam]);

  useLayoutEffect(() => {
    const target = focusNext.current;
    focusNext.current = undefined;
    if (target) (target === "launcher" ? launcher : heading).current?.focus({ preventScroll: true });
  }, [mode]);

  useEffect(() => {
    if (!mounted || mode !== "stage") return;
    if (matchMedia("(pointer: fine)").matches) focusComposer();
    else if (document.activeElement === launcher.current) heading.current?.focus({ preventScroll: true });
  }, [mounted, mode, screen]);

  useEffect(() => {
    const viewport = window.visualViewport;
    const node = widget.current;
    if (!open || !viewport || !node) return;
    const update = () => {
      const keyboard = Math.max(0, innerHeight - viewport.height - viewport.offsetTop);
      node.style.setProperty("--coach-keyboard", `${keyboard}px`);
      node.style.setProperty("--coach-vvh", `${viewport.height}px`);
      node.toggleAttribute("data-keyboard", keyboard > 120);
      node.toggleAttribute("data-short-keyboard", keyboard > 120 && viewport.height < 420);
    };
    update();
    viewport.addEventListener("resize", update);
    viewport.addEventListener("scroll", update);
    return () => {
      viewport.removeEventListener("resize", update);
      viewport.removeEventListener("scroll", update);
      node.style.removeProperty("--coach-keyboard");
      node.style.removeProperty("--coach-vvh");
      node.removeAttribute("data-keyboard");
      node.removeAttribute("data-short-keyboard");
    };
  }, [open, mounted]);

  useEffect(() => {
    const node = stack.current;
    if (mode !== "float" || !node) return;
    const root = document.documentElement;
    const observer = new ResizeObserver(() => root.style.setProperty("--coach-reserve", `${node.offsetHeight + 24}px`));
    observer.observe(node);
    return () => { observer.disconnect(); root.style.removeProperty("--coach-reserve"); };
  }, [mode, mounted]);

  // Progressive step-back on blank-space tap: stage -> float -> closed.
  // Scrolling never accidentally triggers a step-back; when the keyboard is open, first tap blurs it.
  useEffect(() => {
    if (mode === "closed" || (screen === "welcome" && !hasAny)) return;
    let down: { x: number; y: number; time: number; outside: boolean } | null = null;
    const isOutside = (target: Node | null) =>
      Boolean(target) &&
      !stack.current?.contains(target) &&
      !launcher.current?.contains(target) &&
      !widget.current?.querySelector(".coach-thoughts")?.contains(target) &&
      !document.querySelector(".app-masthead")?.contains(target);

    const onPointerDown = (event: PointerEvent) => {
      down = { x: event.clientX, y: event.clientY, time: Date.now(), outside: isOutside(event.target as Node | null) };
    };
    const onPointerUp = (event: PointerEvent) => {
      if (!down || !down.outside) { down = null; return; }
      const dist = Math.hypot(event.clientX - down.x, event.clientY - down.y);
      const elapsed = Date.now() - down.time;
      down = null;
      if (dist >= 8 || elapsed >= 300 || !isOutside(event.target as Node | null)) return;
      if (widget.current?.hasAttribute("data-keyboard")) {
        (document.activeElement as HTMLElement | null)?.blur();
        return;
      }
      if (mode === "stage") { stepBackFromStage(); return; }
      show("closed");
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("pointerup", onPointerUp);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("pointerup", onPointerUp);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, screen, plan?.id, hasAny, hasScheduled]);

  function focusComposer() {
    widget.current?.querySelector<HTMLTextAreaElement>("#goal-coach-input")?.focus({ preventScroll: true });
  }

  function show(next: CoachMode) {
    focusNext.current = next === "closed" || (next === "float" && mode === "stage") ? "launcher"
      : next === "float" ? "heading" : undefined;
    window.history.replaceState(null, "", coachHref(next));
  }

  function openGoal(id: string) {
    goalFocus.id = id;
    router.push(`/?goal=${encodeURIComponent(id)}`);
  }

  async function generate({ goal, context }: GoalBrief, threadId: string) {
    const state = useStore.getState();
    if (!goal || state.coachPending[threadId]) return;
    const origin = window.location.href;
    const token = crypto.randomUUID();
    useStore.setState({ coachPending: { ...state.coachPending, [threadId]: token } });
    setGenerating((ids) => [...ids, threadId]);
    try {
      const lang = useStore.getState().language;
      const result = await generatePlan(
        goal,
        lang,
        (partial) => setStreaming((prev) => ({ ...prev, [threadId]: partial })),
        context,
      );
      const latest = useStore.getState();
      if (latest.coachPending[threadId] !== token || !latest.coachThreads.some((item) => item.id === threadId)) return;
      const existingThread = latest.coachThreads.find((item) => item.id === threadId);
      if (existingThread) {
        latest.saveCoachThread({
          ...existingThread,
          messages: [
            ...existingThread.messages,
            {
              role: "coach",
              text: lang === "en"
                ? "The roadmap is ready. Check the steps above—hit Start when it looks right, or tell me what to adjust."
                : "路线拆好了，看看页面上的步骤。满意就直接点「开始执行」，想调哪里跟我说。",
            },
          ],
        });
      }
      latest.addPlan(prepareGoal({ ...result, context }, localDate(new Date()), [context, goal].filter(Boolean).join("\n")), threadId);
      if (window.location.href === origin) openGoal(result.id);
      else coachSay("目标已生成。", { action: { label: "查看目标", run: () => openGoal(result.id) } });
    } catch (error) {
      coachSay(error instanceof Error ? error.message : "目标暂时拆不出来，请重试。");
    } finally {
      setGenerating((ids) => ids.filter((id) => id !== threadId));
      setStreaming((prev) => {
        if (!(threadId in prev)) return prev;
        const next = { ...prev };
        delete next[threadId];
        return next;
      });
      useStore.setState((latest) => {
        if (latest.coachPending[threadId] !== token) return latest;
        const coachPending = { ...latest.coachPending };
        delete coachPending[threadId];
        return { coachPending };
      });
    }
  }

  function manual({ goal }: GoalBrief, threadId: string) {
    const state = useStore.getState();
    const chat = state.coachThreads.find((item) => item.id === threadId);
    if (!goal || !chat || chat.messages.length) return;
    state.saveCoachThread({
      ...chat, draft: "", messages: [
        { role: "user", text: goal },
        { role: "coach", text: "目标建好了。你可以继续告诉我更多背景。" },
      ],
    });
    const id = crypto.randomUUID();
    state.addPlan(prepareGoal({
      id, goal, summary: "", motivationalQuote: "", createdAt: Date.now(),
      phases: [{ id: crypto.randomUUID(), title: "第一章", description: "", duration: "", steps: [] }],
    }, localDate(new Date())), threadId);
    openGoal(id);
  }

  if (!mounted) return null;

  const taskTitle = task && (task.title || (plan && findPath(plan, task.stepId)?.path.at(-1)?.title));
  const onStage = mode === "stage";
  const isWelcome = screen === "welcome";
  const talking = Boolean(thread?.messages.length);
  const openingLine = isFreshComposer
    ? "说吧，这次想拿下什么目标？交给我来拆，你只管照着做。"
    : undefined;

  const isOverview = screen === "today" || screen === "goals";
  const canSwitchTarget = isOverview && plans.length + draftThreads.length > 1;
  const currentTargetValue = plan ? `plan:${plan.id}` : thread ? `thread:${thread.id}` : "new";
  const contextKind = plan ? "目标" : thread ? "继续" : "新目标";
  const contextTitle = plan
    ? (taskTitle ? `${plan.goal} · ${taskTitle}` : plan.goal)
    : thread
      ? draftTitle(thread)
      : "聊一个新目标";
  const chatPillLabel = plan ? `聊聊：${plan.goal}` : thread ? `继续聊：${draftTitle(thread)}` : "聊一个新目标";

  function handleSwitchTarget(value: string) {
    if (value === "new") {
      router.push("/?chat=new");
      return;
    }
    if (value.startsWith("plan:")) {
      const id = value.slice(5);
      rememberGoal(id);
      useStore.setState({ chatFocus: { kind: "plan", id } });
      return;
    }
    if (value.startsWith("thread:")) {
      const id = value.slice(7);
      useStore.setState({ chatFocus: { kind: "thread", id } });
    }
  }

  function stepBackFromStage() {
    if (isOverview || plan) show("float");
    else if (hasAny) router.push(hasScheduled ? "/?tab=today&view=chat" : "/?tab=goals&view=chat");
  }

  const pageContext: CoachPageContext | undefined =
    screen === "today" || screen === "goals" || screen === "goal"
      ? {
          screen,
          todayLeft,
          goals: plans.slice(0, 40).map((p) => ({ id: p.id, title: p.goal.slice(0, 500), status: planStatus(p, tasks) })),
        }
      : undefined;

  function handleCoachNavigate(nav: CoachNavigate) {
    if (nav.target === "today") router.push("/?tab=today&view=chat");
    else if (nav.target === "goals") router.push("/?tab=goals&view=chat");
    else if (nav.target === "new") router.push("/?chat=new");
    else if (nav.target === "goal") router.push(`/?goal=${encodeURIComponent(nav.goalId)}&view=chat`);
  }

  function pressCoach() {
    if (mode === "closed") { show("float"); return; }
    if (mode === "float") { show("stage"); return; }
    stepBackFromStage();
  }

  return (
    <>
      <CoachAnnouncer />
      <div
        ref={widget}
        className="coach-widget"
        data-mode={mode}
        data-layout={mobile ? "mobile" : "desktop"}
        data-screen={screen}
        data-home={isWelcome ? "" : undefined}
        data-new={isFreshComposer ? "" : undefined}
        data-talking={talking ? "" : undefined}
      >
        <div ref={stack} className="coach-stack">
          {isFreshComposer ? (
            <header className="landing-hero">
              <span className="landing-lockup" role="img" aria-label="Frankie Goal">
                <Image src="/brand-logo.svg" width={2571} height={720} alt="" priority />
              </span>
              <h1 className="landing-slogan">
                {isWelcome ? (
                  <>别光想了，把目标<em>拍板</em>下来。</>
                ) : (
                  <>下一个目标，<em>交给我</em>来拆。</>
                )}
              </h1>
              <p className="landing-sub">
                你说目标，我拆步骤、盯进度。今天这一板子，能不能免看你表现。
              </p>
            </header>
          ) : (
            onStage && <h1 className="coach-subject">{plan?.goal || draftTitle(thread) || "新建目标"}</h1>
          )}
          <section id="goal-coach-panel" className="coach-panel" aria-labelledby="goal-coach-heading"
            aria-hidden={open ? undefined : true} ref={(node) => { if (node) node.inert = !open; }}
            onKeyDown={(event) => {
              if (event.key === "Escape" && !event.defaultPrevented && !event.nativeEvent.isComposing) {
                if (!onStage) show("closed");
                else stepBackFromStage();
                event.stopPropagation();
              }
            }}>
            <h2 id="goal-coach-heading" ref={heading} tabIndex={-1} className="sr-only">目标教练</h2>
            {!isFreshComposer && (
              <header className="coach-panel-head">
                {canSwitchTarget ? (
                  <label className="coach-context coach-context-switch" title={contextTitle}>
                    <span className="coach-context-tag" data-kind={plan ? "goal" : "draft"}>{contextKind}</span>
                    <select
                      aria-label="切换对话对象"
                      value={currentTargetValue}
                      onChange={(event) => handleSwitchTarget(event.target.value)}
                      className="coach-context-select"
                    >
                      {plans.length > 0 && (
                        <optgroup label="已有目标">
                          {plans.map((item) => (
                            <option key={item.id} value={`plan:${item.id}`}>{item.goal}</option>
                          ))}
                        </optgroup>
                      )}
                      {draftThreads.length > 0 && (
                        <optgroup label="聊到一半">
                          {draftThreads.map((item) => (
                            <option key={item.id} value={`thread:${item.id}`}>{draftTitle(item)}</option>
                          ))}
                        </optgroup>
                      )}
                      <option value="new">+ 新建目标</option>
                    </select>
                    <ChevronDown size={13} className="coach-context-chevron" aria-hidden />
                  </label>
                ) : (
                  <p className="coach-context" title={contextTitle}>
                    <span className="coach-context-tag" data-kind={plan ? "goal" : thread ? "draft" : "new"}>{contextKind}</span>
                    <span className="coach-context-name">{contextTitle}</span>
                  </p>
                )}
                <div className="coach-panel-actions">
                  {(isOverview || !plan) && (
                    <Link href="/?chat=new" className="coach-new-link" title="开启全新目标对话">
                      <Plus size={13} aria-hidden /> 新目标
                    </Link>
                  )}
                  {!onStage ? (
                    <button type="button" className="coach-close-btn" onClick={() => show("closed")} aria-label="收起对话" title="收起对话">
                      <X size={17} aria-hidden />
                    </button>
                  ) : (
                    <button type="button" className="coach-return" onClick={stepBackFromStage}>
                      <Minimize2 size={15} aria-hidden /> {plan ? "回到目标" : "收起"}
                    </button>
                  )}
                </div>
              </header>
            )}
            <GoalIntake open={open} generating={Boolean(thread && generating.includes(thread.id))}
              streamingPlan={thread ? streaming[thread.id] : undefined}
              plan={plan} thread={thread} taskId={taskId} language={language} onLanguage={setLanguage}
              onCreateThread={createThread} onGenerate={generate} onManual={manual}
              onStartPlan={(planId) => { useStore.getState().schedulePlan(planId); router.push("/?tab=today"); }}
              page={pageContext} onNavigate={handleCoachNavigate}
              compact={mobile && mode === "float"} onExpand={() => show("stage")}
              opening={openingLine} notice={open && <CoachNotice planId={plan?.id} scoped />} />
          </section>
          {isWelcome && <div className="coach-data"><DataControls /></div>}
        </div>
        {!open && <div className="coach-aside"><CoachNotice planId={screen === "goal" ? plan?.id : undefined} /></div>}
        {hasAny && !onStage && (
          <nav aria-label="状态切换" className="coach-thoughts">
            <Link
              href="/?tab=today"
              aria-current={screen === "today" && mode === "closed" ? "page" : undefined}
              className="coach-thought"
            >
              <CheckSquare size={14} aria-hidden />
              <span>今天</span>
              {todayLeft > 0 && <span className="coach-thought-badge">{todayLeft}</span>}
            </Link>
            <Link
              href="/?tab=goals"
              aria-current={(screen === "goals" || screen === "goal") && mode === "closed" ? "page" : undefined}
              className="coach-thought"
            >
              <Target size={14} aria-hidden />
              <span>目标</span>
            </Link>
            <button
              type="button"
              aria-pressed={mode === "float"}
              aria-label={chatPillLabel}
              title={chatPillLabel}
              onClick={() => show(mode === "float" ? "closed" : "float")}
              className="coach-thought"
              data-active={mode === "float" ? "" : undefined}
            >
              <MessageCircle size={14} aria-hidden />
              <span>聊聊</span>
            </button>
          </nav>
        )}
        <GoalCoach mode={mode} onPress={isWelcome ? undefined : pressCoach} buttonRef={launcher} />
      </div>
    </>
  );
}
