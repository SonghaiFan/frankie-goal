"use client";

import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { ArrowDown, ArrowRight, Loader2, Repeat, Sparkles, Target, Zap } from "lucide-react";
import {
  askGoalCoach, askLocalAgentCoach, MAX_GOAL_CONTEXT, MAX_GOAL_LENGTH,
  type CoachNavigate, type CoachPageContext, type CoachThread, type GoalBrief,
} from "@/features/goals/intake";
import { isLocalBackend } from "@/lib/ai-settings";
import type { Language, PlanResponse } from "@/features/goals/types";
import { Button } from "./ui/button";
import { useStore } from "@/lib/store";
import { currentChapter, findPath, inPlan } from "@/lib/days";
import { localDate } from "@/lib/goal-data";
import { coachProgress } from "@/lib/plan-actions";
import { coachSay, useCoachFeedback } from "@/lib/coach-feedback";
import { useRouter } from "next/navigation";
import { coachRemark } from "@/lib/coach-remark";
import { rememberGoal } from "@/lib/coach-route";
import { useFocusSession } from "@/lib/focus-session";
import { coachBlocks, inlineTokens, stripMarkdown } from "@/lib/coach-markdown";
import { getCopy } from "@/lib/i18n";
import { resolveMutationHref, useMutationReveal } from "@/lib/mutation-hook";
import { openAiSettings } from "./AiSettingsButton";

interface Props {
  open: boolean;
  generating: boolean;
  streamingPlan?: PlanResponse;
  thread?: CoachThread;
  plan?: PlanResponse;
  taskId?: string;
  language: Language;
  onCreateThread: () => string;
  onGenerate: (brief: GoalBrief, threadId: string) => Promise<void>;
  onManual: (brief: GoalBrief, threadId: string) => void;
  onStartPlan?: (planId: string) => void;
  page?: CoachPageContext;
  onNavigate?: (nav: CoachNavigate) => void;
  /** Compact mobile float mode: show either latest 2-line bubble (tap to expand) or 1-row chips, never both. */
  compact?: boolean;
  onExpand?: () => void;
  /** The coach's first line in place of the usual question. */
  opening?: string;
  /** What the coach is saying right now, at the end of the conversation. */
  notice?: ReactNode;
}

function Inline({ text }: { text: string }) {
  return inlineTokens(text).map((token, i) =>
    token.kind === "strong" ? <strong key={i} className="font-bold">{token.text}</strong>
      : token.kind === "code" ? <code key={i} className="rounded bg-ink/5 px-1 py-0.5 text-[0.9em]">{token.text}</code>
      : <Fragment key={i}>{token.text}</Fragment>);
}

function CoachMarkdown({ text }: { text: string }) {
  return coachBlocks(text).map((block, i) => block.kind === "p"
    ? <span key={i} className="coach-md-p">{block.lines.map((line, j) => <Fragment key={j}>{j > 0 && "\n"}<Inline text={line} /></Fragment>)}</span>
    : (() => {
        const List = block.kind;
        return <List key={i} className="coach-md-list">{block.items.map((item, j) => <li key={j}><Inline text={item} /></li>)}</List>;
      })());
}

/** A transcript line cues the shared coach's speaking animation when freshly arrived (`animate`). */
function CoachLine({ text, animate, coachPrefix }: { text: string; animate: boolean; coachPrefix: string }) {
  const letters = useMemo(() => Array.from(text), [text]);
  const [count, setCount] = useState(() => (animate ? 1 : letters.length));
  const line = useRef<HTMLDivElement>(null);
  const speaking = animate && count < letters.length;
  useEffect(() => {
    if (!animate || matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setCount(letters.length);
      return;
    }
    if (!speaking) return;
    const duration = Math.min(600, (letters.length - 1) * 28);
    const started = performance.now();
    let frame: number;
    function reveal(now: number) {
      const progress = Math.max(0, Math.min(1, (now - started) / duration));
      const next = 1 + Math.floor(progress * (letters.length - 1));
      setCount(current => Math.max(current, next));
      if (progress < 1) frame = requestAnimationFrame(reveal);
    }
    frame = requestAnimationFrame(reveal);
    return () => cancelAnimationFrame(frame);
  }, [animate, speaking, letters.length]);
  useEffect(() => {
    const log = line.current?.closest('[role="log"]');
    if (animate && log && log.scrollHeight - log.clientHeight - log.scrollTop < 80) log.scrollTop = log.scrollHeight;
  }, [animate, count]);
  const visible = animate ? letters.slice(0, count).join("") : text;
  return (
    <div ref={line} className="coach-line" data-speaking={speaking ? "" : undefined}>
      <div className="coach-speech">
        <span className="sr-only">{coachPrefix}{stripMarkdown(text)}</span>
        <div aria-hidden="true" className="coach-md"><CoachMarkdown text={visible} /></div>
      </div>
    </div>
  );
}

export function GoalIntake({ open, generating, streamingPlan, thread, plan, taskId, language, onCreateThread, onGenerate, onManual, onStartPlan, page, onNavigate, compact = false, onExpand, opening, notice }: Props) {
  const router = useRouter();
  const copy = getCopy(language);
  const c = copy.intake;
  const [editingId, setEditingId] = useState<string>();
  const [error, setError] = useState<{ id: string; text: string }>();
  const [resetPlanId, setResetPlanId] = useState<string | null>(null);
  const [exampleIndex, setExampleIndex] = useState(0);
  const pending = useStore((state) => Boolean(thread && state.coachPending[thread.id]));
  const task = useStore((state) => state.tasks.find((item) => item.id === taskId && item.planId === plan?.id));
  const planScheduled = useStore((state) => (plan ? inPlan(plan, state.tasks) : true));
  const planHasSteps = Boolean(plan?.phases.some((phase) => phase.steps.length > 0));
  const proposal = thread?.proposal?.planId === plan?.id ? thread?.proposal : undefined;
  const proposedTask = useStore((state) => state.tasks.find((item) => item.id === proposal?.taskId && item.planId === proposal.planId));
  const transcript = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const isComposingRef = useRef(false);
  const lastCompositionEndRef = useRef(0);
  const draftTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastThreadIdRef = useRef<string | undefined>(thread?.id);
  const messages = thread?.messages ?? [];
  const remarksCount = thread?.remarks?.length ?? 0;
  const [inputValue, setInputValue] = useState(thread?.draft ?? "");
  const [scrolledUp, setScrolledUp] = useState(false);
  const inputValueRef = useRef(inputValue);
  inputValueRef.current = inputValue;
  // Track message count seen when entering/switching threads so opening full-screen chat
  // shows history immediately instead of re-typing an already-read last coach message.
  const seenMsgCountRef = useRef<{ threadId?: string; count: number }>({ threadId: thread?.id, count: messages.length });
  if (seenMsgCountRef.current.threadId !== thread?.id) {
    seenMsgCountRef.current = { threadId: thread?.id, count: messages.length };
  }
  const animateLatestCoach =
    open &&
    !compact &&
    messages.length > seenMsgCountRef.current.count &&
    messages.at(-1)?.role === "coach";
  useEffect(() => {
    seenMsgCountRef.current = { threadId: thread?.id, count: messages.length };
  }, [thread?.id, messages.length, compact]);
  const brief = plan ? undefined : thread?.brief;
  const editing = Boolean(brief && editingId === thread?.id);
  const needsReply = messages.at(-1)?.role === "user";
  const saying = useCoachFeedback((state) => state.notices);
  const streamCount = streamingPlan
    ? streamingPlan.phases.reduce((sum, phase) => sum + 1 + phase.steps.length, 0)
    : 0;

  // Flush any unsaved draft before switching to a different thread; never overwrite while typing in the same thread.
  useEffect(() => {
    if (lastThreadIdRef.current !== thread?.id) {
      const prevId = lastThreadIdRef.current;
      if (draftTimerRef.current) {
        clearTimeout(draftTimerRef.current);
        draftTimerRef.current = null;
        if (prevId && !isComposingRef.current) {
          const prevThread = useStore.getState().coachThreads.find((item) => item.id === prevId);
          if (prevThread && prevThread.draft !== inputValueRef.current) {
            useStore.getState().saveCoachThread({ ...prevThread, draft: inputValueRef.current });
          }
        }
      }
      lastThreadIdRef.current = thread?.id;
      const next = thread?.draft ?? "";
      inputValueRef.current = next;
      setInputValue(next);
    }
  }, [thread?.id, thread?.draft]);

  useEffect(() => {
    return () => {
      if (draftTimerRef.current) clearTimeout(draftTimerRef.current);
    };
  }, []);

  // Reliable cross-browser (WebKit + Chromium) auto-resize for multi-line input.
  useLayoutEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    const maxHeight = Math.min(128, Math.round(window.innerHeight * 0.22));
    el.style.height = `${Math.min(el.scrollHeight, maxHeight)}px`;
    el.style.overflowY = el.scrollHeight > maxHeight ? "auto" : "hidden";
  }, [inputValue, open, compact]);

  useEffect(() => {
    if (!open || plan || messages.length || inputValue.trim()) return;
    const id = window.setInterval(() => setExampleIndex((i) => (i + 1) % c.examples.length), 3600);
    return () => window.clearInterval(id);
  }, [open, plan, messages.length, inputValue, c.examples.length]);
  /** Past remarks that follow the first `after` messages; one still being said shows as the live line instead. */
  const remarks = (after: number) => (thread?.remarks ?? [])
    .filter((remark) => Math.min(remark.after, messages.length) === after && !saying.some((item) => item.remarkId === remark.id))
    .map((remark) => <CoachLine key={remark.id} animate={false} text={remark.text} coachPrefix={copy.common.coachPrefix} />);

  const scrollToLatest = (behavior: ScrollBehavior = "auto") => {
    const log = transcript.current;
    if (!log) return;
    if (behavior === "smooth") log.scrollTo({ top: log.scrollHeight, behavior: "smooth" });
    else log.scrollTop = log.scrollHeight;
    setScrolledUp(false);
  };

  // Always jump to the latest message whenever opening full-screen chat (including float -> stage),
  // switching threads, or when new messages / remarks / notices arrive.
  useLayoutEffect(() => {
    if (!open || compact) {
      setScrolledUp(false);
      return;
    }
    scrollToLatest("auto");
    let raf2 = 0;
    const raf1 = requestAnimationFrame(() => {
      scrollToLatest("auto");
      raf2 = requestAnimationFrame(() => scrollToLatest("auto"));
    });
    return () => {
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
    };
  }, [open, compact, messages.length, remarksCount, thread?.id, pending, editing, proposal?.id, streamCount, saying.length]);

  function persistDraft(text: string) {
    const id = thread?.id ?? (text ? onCreateThread() : undefined);
    if (!id) return;
    lastThreadIdRef.current = id;
    const current = useStore.getState().coachThreads.find((item) => item.id === id);
    useStore.getState().saveCoachThread({ id, planId: plan?.id, messages: [], ...current, draft: text });
  }

  function scheduleDraftSave(text: string) {
    if (draftTimerRef.current) clearTimeout(draftTimerRef.current);
    draftTimerRef.current = setTimeout(() => {
      draftTimerRef.current = null;
      if (!isComposingRef.current) persistDraft(text);
    }, 400);
  }

  function handleInputChange(text: string) {
    inputValueRef.current = text;
    setInputValue(text);
    // Never write into Zustand mid-IME composition — avoids re-render/cursor jumps during Pinyin input.
    if (!isComposingRef.current) {
      scheduleDraftSave(text);
    }
  }

  async function ask(retry = false) {
    if (draftTimerRef.current) {
      clearTimeout(draftTimerRef.current);
      draftTimerRef.current = null;
    }
    const liveText = inputValueRef.current.trim();
    const state = useStore.getState();
    const threadId = thread?.id ?? (!retry && liveText ? onCreateThread() : undefined);
    if (!threadId) return;
    lastThreadIdRef.current = threadId;

    const existing = state.coachThreads.find((item) => item.id === threadId);
    const current = existing ?? { id: threadId, planId: plan?.id, messages: [], draft: "" };
    if (state.coachPending[threadId]) return;
    const last = current.messages.at(-1);
    if (retry ? last?.role !== "user" : last?.role === "user" || !liveText) return;

    const text = retry ? last!.text : liveText;
    const sent = retry ? current : {
      ...current, draft: "", pendingTaskId: task?.id, proposal: undefined,
      messages: [...current.messages, { role: "user" as const, text }],
    };
    if (!retry) {
      inputValueRef.current = "";
      setInputValue("");
    }
    const origin = window.location.href;
    const token = crypto.randomUUID();
    useStore.setState({ coachPending: { ...state.coachPending, [sent.id]: token } });
    state.saveCoachThread(sent);
    setError(undefined);
    const latest = () => {
      const store = useStore.getState();
      const saved = store.coachThreads.find((item) => item.id === sent.id);
      if (store.coachPending[sent.id] === token && saved?.messages.length === sent.messages.length &&
          saved.messages.at(-1)?.text === text && saved.messages.at(-1)?.role === "user") return saved;
    };

    try {
      const aiSettings = state.aiSettings;
      const goal = state.plans.find((item) => item.id === sent.planId);
      const chapter = goal && currentChapter(goal);
      const target = state.tasks.find((item) => item.id === sent.pendingTaskId && item.planId === sent.planId);
      const step = goal && target && findPath(goal, target.stepId)?.path.at(-1);

      if (aiSettings && isLocalBackend(aiSettings.backend)) {
        const provider = aiSettings.backend;
        const beforePlanIds = new Set(useStore.getState().plans.map((p) => p.id));
        const contextParts: string[] = [];
        if (language === "en") {
          if (page) contextParts.push(`page=${page.screen}, todayLeft=${page.todayLeft}`);
          if (goal) contextParts.push(`viewing goal "${goal.goal}" (${goal.id}), chapter "${chapter?.title ?? ""}"`);
          if (target) contextParts.push(`focused task "${target.title || step?.title || ""}" (${target.id})`);
        } else {
          if (page) contextParts.push(`当前页面=${page.screen}，今日待办剩余=${page.todayLeft}`);
          if (goal) contextParts.push(`正在查看目标「${goal.goal}」(${goal.id})，当前章「${chapter?.title ?? ""}」`);
          if (target) contextParts.push(`聚焦任务「${target.title || step?.title || ""}」(${target.id})`);
        }
        const localReply = await askLocalAgentCoach({
          provider,
          prompt: text,
          sessionId: sent.agentSessions?.[provider],
          model: aiSettings.model || undefined,
          effort: aiSettings.effort,
          language,
          contextHint: contextParts.join("；"),
        });

        // Pull fresh server plans/tasks immediately if MCP updated the workspace so the linked plan is in store.
        if (localReply.workspaceUpdated) {
          try {
            const wsRes = await fetch("/api/workspace", { cache: "no-store" });
            if (wsRes.ok) {
              const wsJson = (await wsRes.json()) as {
                exists?: boolean;
                updatedAt?: number;
                data?: { plans: PlanResponse[]; tasks: ReturnType<typeof useStore.getState>["tasks"] };
              };
              if (wsJson.exists && wsJson.data) {
                useStore.setState({
                  plans: wsJson.data.plans,
                  tasks: wsJson.data.tasks,
                  ...(typeof wsJson.updatedAt === "number" ? { lastSavedAt: new Date(wsJson.updatedAt) } : {}),
                });
              }
            }
          } catch {
            // Fall back to SSE sync.
          }
        }

        const saved = latest();
        if (!saved) return;
        const latestStore = useStore.getState();
        const createdPlanId =
          localReply.createdPlanIds?.find((id) => latestStore.plans.some((p) => p.id === id)) ??
          latestStore.plans.find((p) => !beforePlanIds.has(p.id))?.id;
        const linkedPlanId = saved.planId ?? createdPlanId;
        const nextSessions = localReply.sessionId
          ? { ...(saved.agentSessions ?? {}), [provider]: localReply.sessionId }
          : saved.agentSessions;
        latestStore.saveCoachThread({
          ...saved,
          ...(linkedPlanId ? { planId: linkedPlanId, brief: undefined } : {}),
          messages: [...saved.messages, { role: "coach", text: localReply.reply }],
          pendingTaskId: undefined,
          agentSessions: nextSessions,
        });
        const stillOnThread =
          window.location.href === origin ||
          new URLSearchParams(window.location.search).get("chat") === sent.id;

        // Post-create/update hook: drop back to half-length mode, switch to the affected page,
        // and unfold the newly created/updated chapter or step.
        if (localReply.lastEffect && stillOnThread) {
          const effect = localReply.lastEffect;
          if (useMutationReveal.getState().trigger(effect)) {
            if (effect.planId) {
              rememberGoal(effect.planId);
              useStore.setState({ chatFocus: { kind: "plan", id: effect.planId } });
            }
            const href = resolveMutationHref(effect, localDate(new Date()));
            if (href) {
              router.push(href);
              return;
            }
          }
        }
        if (!saved.planId && linkedPlanId && stillOnThread) {
          onNavigate?.({ target: "goal", goalId: linkedPlanId });
        }
        return;
      }

      const progress = goal && coachProgress(goal, state.tasks, localDate(new Date()), target?.id, useFocusSession.getState().session?.taskId);
      const reply = await askGoalCoach(sent.messages, language, goal && {
        goal: goal.goal.slice(0, MAX_GOAL_LENGTH),
        context: goal.context ?? "",
        chapter: chapter?.title.slice(0, 500) ?? "",
        checkpoints: chapter?.steps.slice(0, 8).map((step) => step.title.slice(0, 500)) ?? [],
        progress,
        ...(page ? { page } : {}),
        ...(target ? { task: { title: (target.title || step?.title || "").slice(0, 500),
          description: (target.description || step?.description || "").slice(0, 2000) } } : {}),
      }, aiSettings ? { model: aiSettings.model || undefined, effort: aiSettings.effort, apiKey: aiSettings.apiKey } : undefined);
      const saved = latest();
      if (!saved) return;
      const replyText = reply.kind === "review" ? c.briefLockedMsg : reply.text;
      state.saveCoachThread({
        ...saved,
        messages: [...saved.messages, { role: "coach", text: replyText }],
        brief: reply.kind === "review" ? reply.brief : saved.brief,
        pendingTaskId: undefined,
        proposal: goal && reply.kind === "answer" && reply.reschedule ? {
          ...reply.reschedule, planId: goal.id, id: crypto.randomUUID(),
        } : undefined,
      }, reply.kind === "answer" ? reply.context : undefined);
      if (window.location.href === origin) {
        setResetPlanId(goal && reply.kind === "answer" && reply.reset ? goal.id : null);
        if (reply.kind === "answer" && reply.navigate) onNavigate?.(reply.navigate);
      }
    } catch (cause) {
      if (latest()) setError({
        id: sent.id,
        text: cause instanceof Error && !["TimeoutError", "TypeError"].includes(cause.name)
          ? cause.message : c.fallbackReplyError,
      });
    } finally {
      useStore.setState((state) => {
        if (state.coachPending[sent.id] !== token) return state;
        const coachPending = { ...state.coachPending };
        delete coachPending[sent.id];
        return { coachPending };
      });
    }
  }

  function updateBrief(brief: GoalBrief) {
    if (thread) useStore.getState().saveCoachThread({ ...thread, brief });
  }

  function applyProposal() {
    if (!thread || !proposal) return;
    const state = useStore.getState();
    const receipt = state.applyCoachProposal(thread.id, proposal.id);
    if (!receipt) {
      coachSay(c.proposalStale);
      return;
    }
    const effect = {
      id: crypto.randomUUID(),
      at: Date.now(),
      op: "update" as const,
      entity: "task" as const,
      planId: receipt.after.planId,
      stepId: receipt.after.stepId,
      taskId: receipt.after.id,
      date: receipt.after.date,
    };
    if (useMutationReveal.getState().trigger(effect)) {
      rememberGoal(receipt.after.planId);
      useStore.setState({ chatFocus: { kind: "plan", id: receipt.after.planId } });
      const href = resolveMutationHref(effect, localDate(new Date()));
      if (href) router.push(href);
    }
    coachRemark(receipt.after.planId, c.proposalMoved(receipt.after.date), {
      action: { label: copy.common.undo, run: () => {
        const restored = useStore.getState().undoReschedule(receipt);
        const currentCopy = getCopy(useStore.getState().language).intake;
        coachRemark(receipt.after.planId, restored ? currentCopy.proposalRestored(receipt.before.date) : currentCopy.proposalUndoFailed);
      } },
    });
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void ask();
  }

  const lastRemark = thread?.remarks?.at(-1);
  const lastCoachMsg = [...messages].reverse().find((m) => m.role === "coach")?.text;
  const latestCoachLine =
    lastRemark && lastRemark.after >= messages.length
      ? lastRemark.text
      : lastCoachMsg ?? lastRemark?.text;
  const hasDialogue = Boolean(messages.length || thread?.remarks?.length || proposal || resetPlanId || brief || error?.id === thread?.id);
  const showOpening = !hasDialogue && !(compact && !plan);

  return (
    <div className="goal-dialogue" data-compact={compact ? "" : undefined}>
      {compact ? (
        hasDialogue || pending || generating ? (
          <div className="coach-log coach-log-compact" role="log" aria-label={c.logAria} aria-live="polite">
            {pending || generating ? (
              <p role="status" className="flex items-center gap-2 text-xs text-muted-foreground">
                <Loader2 size={13} className="animate-spin" /> {generating ? c.generating : c.replying}
              </p>
            ) : error && error.id === thread?.id ? (
              <div role="alert" className="flex items-center justify-between gap-2 text-xs text-paddle">
                <span className="truncate">{error.text}</span>
                <span className="flex shrink-0 items-center gap-2">
                  {/OPENROUTER|CLI|登录|sign in|login|安装|install|agent|API Key/i.test(error.text) && (
                    <button
                      type="button"
                      onClick={() => {
                        if (/OPENROUTER|API Key/i.test(error.text)) {
                          openAiSettings("openrouter");
                          return;
                        }
                        const backend = useStore.getState().aiSettings?.backend;
                        openAiSettings(backend && isLocalBackend(backend) ? backend : "claude");
                      }}
                      className="font-bold underline"
                    >
                      {copy.ai.setupBtn}
                    </button>
                  )}
                  <button type="button" onClick={() => void ask(true)} className="font-bold underline">{copy.common.retry}</button>
                </span>
              </div>
            ) : latestCoachLine ? (
              <button type="button" onClick={onExpand} className="coach-compact-line" title={c.expandTitle}>
                <span className="sr-only">{copy.common.coachPrefix}</span>
                <span className="coach-compact-text">{stripMarkdown(latestCoachLine)}</span>
              </button>
            ) : null}
          </div>
        ) : null
      ) : (
      <div
        ref={transcript}
        role="log"
        aria-label={c.logAria}
        aria-live="polite"
        className="coach-log"
        onScroll={(event) => {
          const el = event.currentTarget;
          const distFromBottom = el.scrollHeight - el.clientHeight - el.scrollTop;
          setScrolledUp(distFromBottom > 120);
        }}
      >
        {showOpening && <CoachLine animate={open && !compact && messages.length === 0} coachPrefix={copy.common.coachPrefix} text={opening ? opening : task
          ? copy.coach.openingStuck
          : plan ? copy.coach.openingGoal : copy.coach.openingDefault} />}
        {messages.map((message, index) => (
          <Fragment key={`${thread?.id}:${index}`}>
            {remarks(index)}
            {message.role === "coach"
              ? <CoachLine animate={animateLatestCoach && index === messages.length - 1} text={message.text} coachPrefix={copy.common.coachPrefix} />
              : <p className="user-speech"><span className="sr-only">{copy.common.userPrefix}</span>{message.text}</p>}
          </Fragment>
        ))}
        {remarks(messages.length)}
        {pending && !(generating && streamingPlan) && (
          <p role="status" className="mt-3 flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 size={14} className="animate-spin" /> {generating ? c.generating : c.replying}
          </p>
        )}
        {generating && streamingPlan && (
          <div className="coach-review coach-stream-plan space-y-2.5" aria-label={c.streamingAria} aria-live="polite">
            <div className="flex items-center gap-2 text-xs font-semibold text-paddle">
              <Loader2 size={13} className="animate-spin shrink-0" aria-hidden />
              <span>{c.streamingLabel}</span>
            </div>
            {streamingPlan.goal && <p className="text-sm font-bold text-ink">{streamingPlan.goal}</p>}
            {streamingPlan.summary && <p className="text-xs leading-relaxed text-muted-foreground">{streamingPlan.summary}</p>}
            {streamingPlan.phases.length > 0 && (
              <ol className="coach-stream-phases">
                {streamingPlan.phases.map((phase, phaseIndex) => (
                  <li key={phase.id || phaseIndex} className="coach-stream-phase">
                    <p className="coach-stream-phase-title">
                      <span className="coach-stream-num">{String(phaseIndex + 1).padStart(2, "0")}</span>
                      <span>{phase.title}</span>
                      {phase.duration && <span className="coach-stream-dur">{phase.duration}</span>}
                    </p>
                    {phase.steps.length > 0 && (
                      <ul className="coach-stream-steps">
                        {phase.steps.map((step, stepIndex) => {
                          const recurring = Boolean(step.recurrence);
                          return (
                            <li key={step.id || stepIndex} className="coach-stream-step">
                              {recurring
                                ? <Repeat size={11} className="shrink-0 text-ink/60" aria-hidden />
                                : <Zap size={11} className="shrink-0 text-paddle" aria-hidden />}
                              <span className="min-w-0 flex-1">{step.title}</span>
                              {step.estimatedDuration && <span className="shrink-0 text-muted-foreground">{step.estimatedDuration}</span>}
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </li>
                ))}
              </ol>
            )}
          </div>
        )}
        {needsReply && !pending && (
          <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
            <p role="status">{error?.id === thread?.id ? error?.text : c.noReplyYet}</p>
            <Button type="button" size="sm" variant="ghost" onClick={() => void ask(true)}>{c.retryReply}</Button>
            {error && error.id === thread?.id && /OPENROUTER|CLI|登录|sign in|login|安装|install|agent|API Key/i.test(error.text) && (
              <Button
                type="button"
                size="sm"
                variant="paddle"
                onClick={() => {
                  if (/OPENROUTER|API Key/i.test(error.text)) {
                    openAiSettings("openrouter");
                    return;
                  }
                  const backend = useStore.getState().aiSettings?.backend;
                  openAiSettings(backend && isLocalBackend(backend) ? backend : "claude");
                }}
              >
                {/OPENROUTER|API Key/i.test(error.text) ? copy.ai.openKeyCta : copy.ai.openSetupCta}
              </Button>
            )}
          </div>
        )}
        {proposal && proposedTask && thread && (
          <div className="coach-review space-y-2" aria-label={c.proposalAria}>
            <p className="break-words text-sm font-semibold">
              {proposedTask.title || (plan && findPath(plan, proposedTask.stepId)?.path.at(-1)?.title) || c.proposalFallbackTitle}
            </p>
            <p className="text-sm">{c.proposalMove(proposal.from, proposal.to)}</p>
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="paddle" size="sm" disabled={pending} onClick={applyProposal}>{c.proposalConfirm}</Button>
              <Button type="button" variant="ghost" size="sm" onClick={() => useStore.getState().dismissCoachProposal(thread.id, proposal.id)}>
                {c.proposalDismiss}
              </Button>
            </div>
          </div>
        )}
        {plan && resetPlanId === plan.id && (
          <div className="coach-review space-y-2" aria-label={c.resetAria}>
            <p className="text-sm font-semibold">{c.resetQuestion(plan.goal)}</p>
            <p className="text-xs text-muted-foreground">{c.resetNote}</p>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="paddle"
                size="sm"
                onClick={() => {
                  useStore.getState().resetPlan(plan.id);
                  setResetPlanId(null);
                  const effect = {
                    id: crypto.randomUUID(),
                    at: Date.now(),
                    op: "update" as const,
                    entity: "plan" as const,
                    planId: plan.id,
                    phaseId: plan.phases[0]?.id,
                  };
                  if (useMutationReveal.getState().trigger(effect)) {
                    rememberGoal(plan.id);
                    const href = resolveMutationHref(effect, localDate(new Date()));
                    if (href) router.push(href);
                  }
                  coachRemark(plan.id, c.resetDone);
                }}
              >
                {c.resetConfirm}
              </Button>
              <Button type="button" variant="ghost" size="sm" onClick={() => setResetPlanId(null)}>
                {copy.common.cancel}
              </Button>
            </div>
          </div>
        )}
        {brief && thread && !needsReply && !generating && (
          <div className="coach-review space-y-3">
            {editing ? (
              <>
                <label className="block text-sm font-semibold">
                  {c.briefGoalLabel}
                  <textarea rows={2} maxLength={MAX_GOAL_LENGTH} value={brief.goal} onChange={(e) => updateBrief({ ...brief, goal: e.target.value })}
                    className="mt-2 block w-full rounded-lg border border-ink/20 bg-transparent p-2 text-base" />
                </label>
                <label className="block text-sm font-semibold">
                  {c.briefContextLabel}
                  <textarea rows={3} maxLength={MAX_GOAL_CONTEXT} value={brief.context} onChange={(e) => updateBrief({ ...brief, context: e.target.value })}
                    className="mt-2 block w-full rounded-lg border border-ink/20 bg-transparent p-2 text-base" />
                </label>
                <Button variant="paddle" disabled={!brief.goal.trim()} onClick={() => setEditingId(undefined)}>{c.briefSave}</Button>
              </>
            ) : (
              <>
                <p className="text-sm font-bold">{brief.goal}</p>
                {brief.context && <p className="whitespace-pre-wrap text-sm leading-relaxed">{brief.context}</p>}
                <div className="flex flex-wrap items-center gap-2">
                  <Button variant="paddle" disabled={!brief.goal.trim() || pending} onClick={() => {
                    void onGenerate({ goal: brief.goal.trim(), context: brief.context.trim() }, thread.id);
                  }}><Sparkles /> {c.briefGenerate}</Button>
                  <Button variant="ghost" onClick={() => setEditingId(thread.id)}>{c.briefEdit}</Button>
                </div>
              </>
            )}
          </div>
        )}
        {plan && !planScheduled && planHasSteps && !pending && !proposal && resetPlanId !== plan.id && onStartPlan && (
          <div className="coach-start-bar">
            <button type="button" className="coach-start-btn" onClick={() => onStartPlan(plan.id)}>
              <span>{c.startPlanBtn}</span>
              <ArrowRight size={14} aria-hidden />
            </button>
          </div>
        )}
        {notice}
      </div>
      )}
      <form onSubmit={submit} className="coach-form">
        {!compact && scrolledUp && (
          <button
            type="button"
            className="coach-scroll-latest"
            onClick={() => scrollToLatest("smooth")}
            aria-label={c.scrollLatestAria}
          >
            <ArrowDown size={13} aria-hidden />
            <span>{c.scrollLatestLabel}</span>
          </button>
        )}
        <div className="coach-composer flex items-end gap-2">
          <Target className="composer-target mb-2.5 shrink-0 text-paddle" size={18} aria-hidden />
          <textarea
            ref={textareaRef}
            id="goal-coach-input"
            rows={1}
            maxLength={MAX_GOAL_LENGTH}
            aria-label={plan || messages.length ? c.inputAriaReply : c.inputAriaGoal}
            placeholder={plan ? c.placeholderGoal : messages.length ? c.placeholderReply : c.examples[exampleIndex % c.examples.length]}
            value={inputValue}
            onCompositionStart={() => {
              isComposingRef.current = true;
            }}
            onCompositionEnd={(event) => {
              isComposingRef.current = false;
              lastCompositionEndRef.current = performance.now();
              const committed = event.currentTarget.value;
              inputValueRef.current = committed;
              setInputValue(committed);
              scheduleDraftSave(committed);
            }}
            onChange={(event) => handleInputChange(event.target.value)}
            onBlur={() => {
              if (!isComposingRef.current && inputValueRef.current !== (thread?.draft ?? "")) {
                persistDraft(inputValueRef.current);
              }
            }}
            onKeyDown={(event) => {
              if (event.key !== "Enter") return;
              // Guard against macOS WebKit/Safari IME Enter (keyCode 229 & compositionend firing before keydown).
              if (
                isComposingRef.current ||
                event.nativeEvent.isComposing ||
                event.keyCode === 229 ||
                performance.now() - lastCompositionEndRef.current < 80
              ) {
                return;
              }
              // Shift+Enter or Option/Alt+Enter inserts a newline cleanly.
              if (event.shiftKey || event.altKey) return;
              event.preventDefault();
              if (!pending && !needsReply && inputValueRef.current.trim()) {
                void ask();
              }
            }}
            className="min-w-0 flex-1 resize-none bg-transparent py-2 text-base leading-snug outline-none"
          />
          <button type="submit" aria-label={c.sendAria} className="coach-send mb-0.5"
            disabled={pending || needsReply || !inputValue.trim()}><ArrowRight size={20} /></button>
        </div>
        {inputValue.trim() && !messages.length && !plan && (
          <div className="mt-1 flex justify-end">
            <Button type="button" variant="ghost" size="sm"
              onClick={() => {
                const goalText = inputValueRef.current.trim();
                if (!goalText) return;
                const id = thread?.id ?? onCreateThread();
                inputValueRef.current = "";
                setInputValue("");
                onManual({ goal: goalText, context: "" }, id);
              }}>{c.manualCreate}</Button>
          </div>
        )}
      </form>
    </div>
  );
}
