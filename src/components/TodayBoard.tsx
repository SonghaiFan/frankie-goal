"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Loader2, Plus } from "lucide-react";
import type { PlanResponse } from "@/features/goals/types";
import { coachSay } from "@/lib/coach-feedback";
import { coachRemark } from "@/lib/coach-remark";
import { chapterCleared, currentChapter, dayItems, findPath, inPlan, needsPlanning, nextLeaves, pullExtraHabitRun, streak } from "@/lib/days";
import { setFocusSession, useFocusSession, type FocusSession } from "@/lib/focus-session";
import { localDate, type ScheduledTask } from "@/lib/goal-data";
import { focusJobKey, planDay, planJobKey, startFocusAsync, useJobs } from "@/lib/jobs";
import { nextFutureAction, planningToday } from "@/lib/next-action";
import { addDays } from "@/lib/scheduler";
import { useStore } from "@/lib/store";
import { AutoDay } from "./AutoDay";
import { useChapterActions } from "./ChapterPath";
import { DayList } from "./DayList";
import { HistoryDetails } from "./History";
import { PaddleMark, usePaddle } from "./Paddle";
import { Button } from "./ui/button";

const WEEKDAYS = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];

function StartScreen({ focus, title, onLeave, onCancel, onFinish }: {
  focus: FocusSession; title: string; onLeave: () => void; onCancel: () => void; onFinish: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const element = dialog.current!;
    element.showModal();
    const id = window.setInterval(() => {
      const current = Date.now();
      setNow(current);
      if (current >= focus.endsAt) window.clearInterval(id);
    }, 250);
    return () => { window.clearInterval(id); element.close(); };
  }, [focus.endsAt]);
  const left = Math.max(0, Math.ceil((focus.endsAt - now) / 1000));
  return (
    <dialog ref={dialog} className="task-start-screen" aria-labelledby="start-title"
      onCancel={(event) => { event.preventDefault(); onLeave(); }}>
      <div className="task-start-content">
        <p>5 分钟 · 最小启动动作</p>
        <h2 id="start-title">{title}</h2>
        <p>{focus.action}</p>
        <time role="timer" aria-label="启动动作倒计时">{Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}</time>
        {left === 0 && <p role="status" className="coach-speech text-ink"><span className="sr-only">教练：</span>5 分钟到了。热身结束，现在乖乖开始今天这一项。</p>}
        <div className="flex flex-wrap justify-center gap-4">
          <button type="button" onClick={onLeave}>返回清单</button>
          <button type="button" onClick={onCancel}>取消启动</button>
          <button type="button" onClick={onFinish}>已完成启动动作，开始任务</button>
        </div>
      </div>
    </dialog>
  );
}

function ChapterPassCheck({ plan }: { plan: PlanResponse }) {
  const actions = useChapterActions(plan);
  const paddle = usePaddle();
  const chapter = currentChapter(plan);
  if (!chapter || !chapterCleared(chapter)) return null;
  if (actions.busy) {
    return (
      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        <Loader2 size={14} className="animate-spin" /> {plan.goal}：{actions.busy}
      </p>
    );
  }
  return (
    <div className="today-pass relative space-y-2.5">
      {paddle.overlay}
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-xs font-bold uppercase tracking-widest text-paddle">通关检测</p>
        <Link href={`/?goal=${encodeURIComponent(plan.id)}`} className="text-xs font-semibold text-muted-foreground hover:text-ink">
          {plan.goal}
        </Link>
      </div>
      <p className="text-lg font-extrabold tracking-tight">
        {chapter.outcome ? `${chapter.outcome.replace(/[。.]$/, "")}了吗？` : `「${chapter.title}」拿下了吗？`}
      </p>
      <div className="flex gap-2">
        <Button variant="paddle" size="sm" onClick={() => {
          paddle.play("stamp", "通关。板子给你鼓个掌。", { planId: plan.id, done: `「${chapter.title}」` });
          void actions.pass(chapter);
        }}>通关</Button>
        <Button variant="ghost" size="sm" onClick={() => void actions.notYet(chapter)}>再练几天</Button>
      </div>
    </div>
  );
}

/**
 * Aggregated today list across every scheduled goal, rendered at the top of the front page.
 */
export function TodayBoard() {
  const plans = useStore((s) => s.plans);
  const tasks = useStore((s) => s.tasks);
  const session = useFocusSession((s) => s.session);
  const activeJobs = useJobs((s) => s.active);
  const [showFocus, setShowFocus] = useState(true);
  const mounted = useRef(true);
  useEffect(() => () => { mounted.current = false; }, []);
  const preparingId = Object.keys(activeJobs).find((k) => k.startsWith("focus:"))?.slice(6) ?? null;

  const now = new Date();
  const today = localDate(now);
  const tomorrow = addDays(today, 1);

  const scheduled = plans.filter((p) => inPlan(p, tasks));
  const scheduledIds = new Set(scheduled.map((p) => p.id));
  const items = dayItems(tasks, today).filter((t) => scheduledIds.has(t.planId));
  const plannedCount = items.filter((t) => !t.skipped).length;
  const doneCount = items.filter((t) => t.done && !t.skipped).length;
  const unplanned = planningToday(scheduled, tasks, today);
  const allDone = !unplanned && items.length > 0 && items.every((t) => t.done || t.skipped);
  const days = streak(tasks, today);

  const focusTask = session ? tasks.find((t) => t.id === session.taskId) : undefined;
  const focusPlan = focusTask ? plans.find((p) => p.id === focusTask.planId) : undefined;
  const focusStep = focusTask && focusPlan ? findPath(focusPlan, focusTask.stepId)?.path.at(-1) : undefined;
  const focusTitle = focusTask?.title || focusStep?.title || "最小启动";

  // Clear the focus session if the task was completed, skipped, started, or removed.
  useEffect(() => {
    if (!session) return;
    const target = tasks.find((t) => t.id === session.taskId);
    if (!target || target.done || target.skipped || target.startedAt) setFocusSession(null);
  }, [session, tasks]);

  if (!scheduled.length) {
    return (
      <section aria-labelledby="today-board-title" className="today-empty">
        <h1 id="today-board-title" className="today-title">今天还没有任务</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          先在「目标」里点「开始执行」，今天的清单就会自动出现在这里。
        </p>
        <div className="mt-5 flex flex-wrap justify-center gap-3">
          <Link href="/?tab=goals" className="inline-flex h-10 items-center justify-center rounded-xl bg-paddle px-5 text-sm font-bold text-white hover:bg-ink">
            去选一个目标 →
          </Link>
          <Link href="/?chat=new" className="inline-flex h-10 items-center justify-center rounded-xl border border-ink/15 px-4 text-sm font-semibold text-ink hover:bg-white/70">
            新建目标
          </Link>
        </div>
      </section>
    );
  }

  const clearedPlans = scheduled.filter((p) => {
    const ch = currentChapter(p);
    return Boolean(ch && chapterCleared(ch));
  });
  const planningPlans = scheduled.filter((p) => {
    const ch = currentChapter(p);
    return !(ch && chapterCleared(ch)) && needsPlanning(p, tasks, today);
  });

  const future = !unplanned ? nextFutureAction(scheduled, tasks, today) : undefined;
  const extraPlan = !unplanned && !future
    ? scheduled.find((p) => nextLeaves(p, tasks, 1, { unsplitAsLeaf: true }).leaves.length > 0)
    : undefined;
  const advancing = Boolean(extraPlan && activeJobs[planJobKey(extraPlan.id, today)]);
  const hasExtraHabit = !unplanned && !future && !extraPlan && Boolean(pullExtraHabitRun(scheduled, tasks, today, () => "probe"));
  const canContinue = Boolean(future || extraPlan || hasExtraHabit);
  const tomorrowItems = allDone ? dayItems(tasks, tomorrow).filter((t) => scheduledIds.has(t.planId)) : [];

  async function beginFocus(task: ScheduledTask) {
    if (session?.taskId === task.id) { setShowFocus(true); return; }
    if (preparingId && preparingId !== task.id) return;
    const started = await startFocusAsync(task, () => mounted.current && !useFocusSession.getState().session);
    if (started && mounted.current) setShowFocus(true);
  }

  function finishKickoff() {
    if (!session || !focusTask) return;
    setFocusSession(null);
    useStore.getState().startTask(focusTask.id);
    coachRemark(focusTask.planId, `「${focusTitle}」启动完了。不错，趁热把整项拿下，做完来交差。`);
  }

  function cancelFocus() {
    if (!session || !focusTask) return;
    setFocusSession(null);
    coachRemark(focusTask.planId, `「${focusTitle}」先撤回了。借口我记下了，准备好立刻回来。`);
  }

  async function advance() {
    if (advancing) return;
    const state = useStore.getState();
    const active = state.plans.filter((p) => inPlan(p, state.tasks));
    // 1. Move an existing future one-off task into today.
    const nextFuture = nextFutureAction(active, state.tasks, today);
    if (nextFuture) {
      const order = state.tasks.reduce(
        (n, t) => (t.date === today && t.planId === nextFuture.planId ? Math.max(n, (t.order ?? 0) + 1) : n),
        0,
      );
      useStore.setState({
        tasks: state.tasks.map((t) => (t.id === nextFuture.id ? { ...t, date: today, order } : t)),
        lastSavedAt: new Date(),
      });
      return;
    }
    // 2. Plan one more unscheduled one-off leaf (splitting if needed).
    if (extraPlan) {
      try {
        await planDay(extraPlan, today, { extra: true });
      } catch {
        coachSay("下一项暂时没排出来，请重试。");
      }
      return;
    }
    // 3. Pull the next upcoming run of an active recurring task into today.
    const nextTasks = pullExtraHabitRun(active, state.tasks, today);
    if (nextTasks) useStore.setState({ tasks: nextTasks, lastSavedAt: new Date() });
  }

  return (
    <section aria-labelledby="today-board-title" className="today-board">
      {session && showFocus && (
        <StartScreen
          key={session.taskId}
          focus={session}
          title={focusTitle}
          onLeave={() => setShowFocus(false)}
          onCancel={cancelFocus}
          onFinish={finishKickoff}
        />
      )}

      <header className="today-board-head">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          <div className="flex items-baseline gap-2.5">
            <h1 id="today-board-title" className="today-title">今天</h1>
            <p className="today-date">
              <span className="tabular-nums">{now.getMonth() + 1}月{now.getDate()}日</span>{" "}
              <span>{WEEKDAYS[now.getDay()]}</span>
            </p>
          </div>
          {plannedCount > 0 && (
            <p aria-live="polite" className="text-xs font-semibold tabular-nums text-muted-foreground">
              完成 {doneCount}/{plannedCount}
            </p>
          )}
        </div>
        {plannedCount > 0 && (
          <div
            role="progressbar"
            aria-label="今日完成进度"
            aria-valuemin={0}
            aria-valuemax={plannedCount}
            aria-valuenow={doneCount}
            className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-ink/10"
          >
            <div className="h-full rounded-full bg-paddle motion-safe:transition-[width]" style={{ width: `${(100 * doneCount) / plannedCount}%` }} />
          </div>
        )}
      </header>

      <div className="today-board-body">
        {items.length > 0 && (
          <DayList
            date={today}
            onStartFocus={(task) => void beginFocus(task)}
            preparingTaskId={preparingId}
          />
        )}

        {planningPlans.map((p) => (
          <div key={`${p.id}:${today}`} className="py-1">
            {scheduled.length > 1 && <p className="mb-1 text-xs font-semibold text-muted-foreground">{p.goal}</p>}
            <AutoDay plan={p} date={today} />
          </div>
        ))}

        {clearedPlans.map((p) => <ChapterPassCheck key={p.id} plan={p} />)}

        {allDone && !clearedPlans.length && (
          <div className="today-done flex items-center gap-4">
            <div className="flex-1 space-y-1.5">
              <p className="text-lg font-black tracking-tight">今天的都划完了。表现不错，板子先收起来。</p>
              {days > 1 && <p className="text-xs text-muted-foreground">连续第 {days} 天。</p>}
              {canContinue && (
                <div className="pt-1">
                  <Button variant="paddle" size="sm" disabled={advancing} onClick={() => void advance()}>
                    {advancing ? "正在排下一项…" : "我还能做更多"}
                  </Button>
                </div>
              )}
            </div>
            <PaddleMark size={52} className="shrink-0 rotate-[60deg]" />
          </div>
        )}

        {!allDone && items.length > 0 && canContinue && (
          <div className="pt-1">
            <button
              type="button"
              disabled={advancing}
              onClick={() => void advance()}
              className="inline-flex items-center gap-1 text-xs font-bold text-muted-foreground hover:text-paddle disabled:opacity-50"
            >
              <Plus size={14} aria-hidden /> {advancing ? "正在排下一项…" : "我还能做更多，再排一项"}
            </button>
          </div>
        )}

        {!items.length && !planningPlans.length && !clearedPlans.length && (
          <p className="py-2 text-sm text-muted-foreground">今天没有要做的事。</p>
        )}

        {allDone && tomorrowItems.length > 0 && (
          <section aria-label="明天" className="mt-2 border-t border-ink/10 pt-3">
            <h2 className="mb-1 flex items-baseline gap-2 text-xs font-bold text-muted-foreground">
              明天 <span className="font-normal">{tomorrowItems.length} 项，已经排好</span>
            </h2>
            <DayList date={tomorrow} readOnly />
          </section>
        )}
      </div>

      <HistoryDetails className="today-history" />
    </section>
  );
}
