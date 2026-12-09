"use client";

import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { ArrowRight, Loader2, Repeat, Sparkles, Target, Zap } from "lucide-react";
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
import { coachRemark } from "@/lib/coach-remark";
import { useFocusSession } from "@/lib/focus-session";

interface Props {
  open: boolean;
  generating: boolean;
  streamingPlan?: PlanResponse;
  thread?: CoachThread;
  plan?: PlanResponse;
  taskId?: string;
  language: Language;
  onLanguage: (language: Language) => void;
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

/** A transcript line cues the shared coach's speaking animation. */
function CoachLine({ text, active }: { text: string; active: boolean }) {
  const letters = useMemo(() => Array.from(text), [text]);
  const [count, setCount] = useState(1);
  const line = useRef<HTMLDivElement>(null);
  const speaking = active && count < letters.length;
  useEffect(() => {
    if (!active || matchMedia("(prefers-reduced-motion: reduce)").matches) {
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
  }, [active, speaking, letters.length]);
  useEffect(() => {
    const log = line.current?.closest('[role="log"]');
    if (active && log && log.scrollHeight - log.clientHeight - log.scrollTop < 60) log.scrollTop = log.scrollHeight;
  }, [active, count]);
  return (
    <div ref={line} className="coach-line" data-speaking={speaking ? "" : undefined}>
      <p className="coach-speech"><span className="sr-only">教练：{text}</span><span aria-hidden="true">{active ? letters.slice(0, count).join("") : text}</span></p>
    </div>
  );
}

const EXAMPLES = [
  "例如：3 个月学会弹一首吉他曲",
  "例如：每天阅读 30 分钟，读完 5 本书",
  "例如：两周完成个人作品集网站",
];

export function GoalIntake({ open, generating, streamingPlan, thread, plan, taskId, language, onLanguage, onCreateThread, onGenerate, onManual, onStartPlan, page, onNavigate, compact = false, onExpand, opening, notice }: Props) {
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
  const messages = thread?.messages ?? [];
  const draft = thread?.draft ?? "";
  const brief = plan ? undefined : thread?.brief;
  const editing = Boolean(brief && editingId === thread?.id);
  const needsReply = messages.at(-1)?.role === "user";
  const saying = useCoachFeedback((state) => state.notices);
  const streamCount = streamingPlan
    ? streamingPlan.phases.reduce((sum, phase) => sum + 1 + phase.steps.length, 0)
    : 0;

  useEffect(() => {
    if (!open || plan || messages.length || draft.trim()) return;
    const id = window.setInterval(() => setExampleIndex((i) => (i + 1) % EXAMPLES.length), 3600);
    return () => window.clearInterval(id);
  }, [open, plan, messages.length, draft]);
  /** Past remarks that follow the first `after` messages; one still being said shows as the live line instead. */
  const remarks = (after: number) => (thread?.remarks ?? [])
    .filter((remark) => Math.min(remark.after, messages.length) === after && !saying.some((item) => item.remarkId === remark.id))
    .map((remark) => <CoachLine key={remark.id} active={false} text={remark.text} />);

  useLayoutEffect(() => {
    const log = transcript.current;
    if (open && log) log.scrollTop = log.scrollHeight;
  }, [open, messages.length, thread?.id, pending, editing, proposal?.id, streamCount]);

  function changeDraft(text: string) {
    const id = thread?.id ?? onCreateThread();
    const current = useStore.getState().coachThreads.find((item) => item.id === id);
    useStore.getState().saveCoachThread({ id, planId: plan?.id, messages: [], ...current, draft: text });
  }

  async function ask(retry = false) {
    if (!thread) return;
    const state = useStore.getState();
    const current = state.coachThreads.find((item) => item.id === thread.id);
    if (!current || state.coachPending[thread.id]) return;
    const last = current.messages.at(-1);
    if (retry ? last?.role !== "user" : last?.role === "user" || !current.draft.trim()) return;

    const text = retry ? last!.text : current.draft.trim();
    const sent = retry ? current : {
      ...current, draft: "", pendingTaskId: task?.id, proposal: undefined,
      messages: [...current.messages, { role: "user" as const, text }],
    };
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
        const contextParts: string[] = [];
        if (page) contextParts.push(`当前页面=${page.screen}，今日待办剩余=${page.todayLeft}`);
        if (goal) contextParts.push(`正在查看目标「${goal.goal}」(${goal.id})，当前章「${chapter?.title ?? ""}」`);
        if (target) contextParts.push(`聚焦任务「${target.title || step?.title || ""}」(${target.id})`);
        const localReply = await askLocalAgentCoach({
          provider,
          prompt: text,
          sessionId: sent.agentSessions?.[provider],
          model: aiSettings.model || undefined,
          effort: aiSettings.effort,
          language,
          contextHint: contextParts.join("；"),
        });
        const saved = latest();
        if (!saved) return;
        const nextSessions = localReply.sessionId
          ? { ...(saved.agentSessions ?? {}), [provider]: localReply.sessionId }
          : saved.agentSessions;
        state.saveCoachThread({
          ...saved,
          messages: [...saved.messages, { role: "coach", text: localReply.reply }],
          pendingTaskId: undefined,
          agentSessions: nextSessions,
        });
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
      }, aiSettings ? { model: aiSettings.model || undefined, effort: aiSettings.effort } : undefined);
      const saved = latest();
      if (!saved) return;
      const replyText = reply.kind === "review"
        ? (language === "en" ? "I’ve locked in your goal. Confirm it below—no stalling." : "目标我替你定好了。没问题就点下面确认，别磨蹭。")
        : reply.text;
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
          ? cause.message : "刚才没回上来。你的消息已保存，可以重试。",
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
      coachSay("这个调整已不适用。请让教练根据当前计划重新提议。");
      return;
    }
    coachRemark(receipt.after.planId, `任务已改到 ${receipt.after.date}。`, {
      action: { label: "撤销", run: () => {
        const restored = useStore.getState().undoReschedule(receipt);
        coachRemark(receipt.after.planId, restored ? `已恢复到 ${receipt.before.date}。` : "任务已变化，无法撤销这次调整。");
      } },
    });
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void ask();
  }

  const latestCoachLine = [...messages].reverse().find((m) => m.role === "coach")?.text
    ?? thread?.remarks?.at(-1)?.text;
  const hasDialogue = Boolean(messages.length || thread?.remarks?.length || proposal || resetPlanId || brief);
  const showOpening = !hasDialogue && !(compact && !plan);

  return (
    <div className="goal-dialogue" data-compact={compact ? "" : undefined}>
      {compact ? (
        hasDialogue ? (
          <div className="coach-log coach-log-compact" role="log" aria-label="和教练的对话" aria-live="polite">
            {pending ? (
              <p role="status" className="flex items-center gap-2 text-xs text-muted-foreground">
                <Loader2 size={13} className="animate-spin" /> {generating ? "正在拆解目标…" : "教练正在回复…"}
              </p>
            ) : latestCoachLine ? (
              <button type="button" onClick={onExpand} className="coach-compact-line" title="点开查看完整对话">
                <span className="sr-only">教练：</span>{latestCoachLine}
              </button>
            ) : null}
          </div>
        ) : null
      ) : (
      <div ref={transcript} role="log" aria-label="和教练的对话" aria-live="polite"
        className="coach-log">
        {showOpening && <CoachLine active={open} text={opening ? opening : task
          ? "卡在这项了？少找借口，说哪里卡住了，我带你跨过去。"
          : plan ? "汇报一下进度？还是想让我帮你调一下节奏？" : "说吧，这次想拿下什么目标？"} />}
        {messages.map((message, index) => (
          <Fragment key={`${thread?.id}:${index}`}>
            {remarks(index)}
            {message.role === "coach"
              ? <CoachLine active={open && index === messages.length - 1} text={message.text} />
              : <p className="user-speech"><span className="sr-only">你：</span>{message.text}</p>}
          </Fragment>
        ))}
        {remarks(messages.length)}
        {pending && !(generating && streamingPlan) && (
          <p role="status" className="mt-3 flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 size={14} className="animate-spin" /> {generating ? "正在拆解目标…" : "教练正在回复…"}
          </p>
        )}
        {generating && streamingPlan && (
          <div className="coach-review coach-stream-plan space-y-2.5" aria-label="实时拆解预览" aria-live="polite">
            <div className="flex items-center gap-2 text-xs font-semibold text-paddle">
              <Loader2 size={13} className="animate-spin shrink-0" aria-hidden />
              <span>正在拆解路线…</span>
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
            <p role="status">{error?.id === thread?.id ? error?.text : "这条消息还没有收到回复。"}</p>
            <Button type="button" size="sm" variant="ghost" onClick={() => void ask(true)}>重试回复</Button>
          </div>
        )}
        {proposal && proposedTask && thread && (
          <div className="coach-review space-y-2" aria-label="计划调整提案">
            <p className="break-words text-sm font-semibold">
              {proposedTask.title || (plan && findPath(plan, proposedTask.stepId)?.path.at(-1)?.title) || "任务改期"}
            </p>
            <p className="text-sm">从 {proposal.from} 改到 {proposal.to}</p>
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="paddle" size="sm" disabled={pending} onClick={applyProposal}>确认改期</Button>
              <Button type="button" variant="ghost" size="sm" onClick={() => useStore.getState().dismissCoachProposal(thread.id, proposal.id)}>
                忽略提案
              </Button>
            </div>
          </div>
        )}
        {plan && resetPlanId === plan.id && (
          <div className="coach-review space-y-2" aria-label="重置目标提案">
            <p className="text-sm font-semibold">重置「{plan.goal}」的所有章节进度和任务？</p>
            <p className="text-xs text-muted-foreground">会回到第一章重新开始，原目标拆解和对话记录保留。</p>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="paddle"
                size="sm"
                onClick={() => {
                  useStore.getState().resetPlan(plan.id);
                  setResetPlanId(null);
                  coachRemark(plan.id, "已重置进度和任务，第一章已重新打开。");
                }}
              >
                确认重置
              </Button>
              <Button type="button" variant="ghost" size="sm" onClick={() => setResetPlanId(null)}>
                取消
              </Button>
            </div>
          </div>
        )}
        {brief && thread && !needsReply && !generating && (
          <div className="coach-review space-y-3">
            {editing ? (
              <>
                <label className="block text-sm font-semibold">
                  目标
                  <textarea rows={2} maxLength={MAX_GOAL_LENGTH} value={brief.goal} onChange={(e) => updateBrief({ ...brief, goal: e.target.value })}
                    className="mt-2 block w-full rounded-lg border border-ink/20 bg-transparent p-2 text-base" />
                </label>
                <label className="block text-sm font-semibold">
                  目标背景
                  <textarea rows={3} maxLength={MAX_GOAL_CONTEXT} value={brief.context} onChange={(e) => updateBrief({ ...brief, context: e.target.value })}
                    className="mt-2 block w-full rounded-lg border border-ink/20 bg-transparent p-2 text-base" />
                </label>
                <Button variant="paddle" disabled={!brief.goal.trim()} onClick={() => setEditingId(undefined)}>保存修改</Button>
              </>
            ) : (
              <>
                <p className="text-sm font-bold">{brief.goal}</p>
                {brief.context && <p className="whitespace-pre-wrap text-sm leading-relaxed">{brief.context}</p>}
                <div className="flex flex-wrap items-center gap-2">
                  <Button variant="paddle" disabled={!brief.goal.trim() || pending} onClick={() => {
                    void onGenerate({ goal: brief.goal.trim(), context: brief.context.trim() }, thread.id);
                  }}><Sparkles /> 生成目标计划</Button>
                  <Button variant="ghost" onClick={() => setEditingId(thread.id)}>修改目标</Button>
                </div>
              </>
            )}
          </div>
        )}
        {plan && !planScheduled && planHasSteps && !pending && !proposal && resetPlanId !== plan.id && onStartPlan && (
          <div className="coach-start-bar">
            <button type="button" className="coach-start-btn" onClick={() => onStartPlan(plan.id)}>
              <span>满意了，开始执行</span>
              <ArrowRight size={14} aria-hidden />
            </button>
          </div>
        )}
        {notice}
      </div>
      )}
      <form onSubmit={submit} className="coach-form">
        <div className="coach-composer flex items-center gap-2">
          <Target className="composer-target shrink-0 text-paddle" size={18} aria-hidden />
          <textarea
            id="goal-coach-input"
            rows={1}
            maxLength={MAX_GOAL_LENGTH}
            aria-label={plan || messages.length ? "回复教练" : "你想实现的目标"}
            placeholder={plan ? "汇报进度，或让我帮你调计划…" : messages.length ? "乖乖回答…" : EXAMPLES[exampleIndex]}
            value={draft}
            onChange={(event) => changeDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                event.preventDefault();
                event.currentTarget.form?.requestSubmit();
              }
            }}
            className="min-w-0 flex-1 resize-none bg-transparent py-2 text-base outline-none"
          />
          <button type="submit" aria-label="发送给教练" className="coach-send"
            disabled={pending || needsReply || !draft.trim()}><ArrowRight size={20} /></button>
        </div>
        {draft.trim() && !messages.length && !plan && thread && (
          <div className="mt-1 flex flex-wrap items-center gap-1">
            <Button type="button" variant="ghost" size="sm"
              onClick={() => onManual({ goal: draft.trim(), context: "" }, thread.id)}>手动创建</Button>
            <Button type="button" variant="ghost" size="sm" aria-label={`拆解语言：${language === "zh" ? "中文" : "English"}`}
              onClick={() => onLanguage(language === "zh" ? "en" : "zh")} className="ml-auto">
              {language === "zh" ? "中文" : "English"}
            </Button>
          </div>
        )}
      </form>
    </div>
  );
}
