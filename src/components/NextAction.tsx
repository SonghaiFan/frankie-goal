"use client";
import { useEffect, useRef, useState } from "react";
import { CopyTaskPrompt } from "./CopyTaskPrompt";
import Link from "next/link";
import { Check } from "lucide-react";
import { toast } from "sonner";
import { fetchFocusAction } from "@/features/goals/day-client";
import { useStore } from "@/lib/store";
import { localDate } from "@/lib/goal-data";
import { nextAction, nextFutureAction, planningToday } from "@/lib/next-action";
import { findPath, inPlan, nextLeaves, streak } from "@/lib/days";
import { planDay } from "./AutoDay";
import { Button } from "./ui/button";
import { PaddleMark, usePaddle } from "./Paddle";

function StartScreen({ focus, title, onLeave, onFinish }: {
  focus: FocusSession; title: string; onLeave: () => void; onFinish: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const element = dialog.current!;
    element.showModal();
    const id = window.setInterval(() => setNow(Date.now()), 250);
    return () => { window.clearInterval(id); element.close(); };
  }, []);
  const left = Math.max(0, Math.ceil((focus.endsAt - now) / 1000));
  useEffect(() => { if (!left) onLeave(); }, [left, onLeave]);
  return (
    <dialog ref={dialog} className="task-start-screen" aria-labelledby="start-title"
      onCancel={(event) => { event.preventDefault(); onLeave(); }}>
      <div className="task-start-content">
        <h2 id="start-title">{title}</h2>
        {focus.action && focus.action !== title && <p>{focus.action}</p>}
        <time role="timer" aria-label="开工倒计时">{Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}</time>
        <div className="flex flex-wrap justify-center gap-4">
          <button onClick={onLeave}>已进入状态</button>
          <button onClick={onFinish}>确认整项完成</button>
        </div>
      </div>
    </dialog>
  );
}

type FocusSession = { taskId: string; action: string; endsAt: number };
const sessionKey = "frankie-goal.pomodoro";

function restoreFocus(): FocusSession | null {
  try {
    const saved = JSON.parse(sessionStorage.getItem(sessionKey) || "null");
    return saved && typeof saved.taskId === "string" && typeof saved.action === "string" &&
      Number.isFinite(saved.endsAt) && saved.endsAt > Date.now() ? saved : null;
  } catch {
    return null;
  }
}

export function NextAction() {
  const tasks = useStore((s) => s.tasks), plans = useStore((s) => s.plans);
  const start = useStore((s) => s.startTask), toggle = useStore((s) => s.toggleTask);
  const [session, setSession] = useState<FocusSession | null>(restoreFocus);
  useEffect(() => {
    try {
      if (session) sessionStorage.setItem(sessionKey, JSON.stringify(session));
      else sessionStorage.removeItem(sessionKey);
    } catch { /* Storage is optional for the running timer. */ }
  }, [session]);

  const [advancing, setAdvancing] = useState(false);
  const [lastQuip, setLastQuip] = useState("");

  const paddle = usePaddle();
  const today = localDate(new Date());
  const task = nextAction(tasks, today);
  const focus = session?.taskId === task?.id ? session : null;
  const quip = paddle.quip || lastQuip;

  if (!task) {
    const unplanned = planningToday(plans, tasks, today);
    const planned = plans.some((p) => inPlan(p, tasks));
    const todays = tasks.filter((t) => t.date === today);
    const allDone = !unplanned && todays.length > 0 && todays.every((t) => t.done || t.skipped);
    const days = streak(tasks, today);
    const future = !unplanned && nextFutureAction(plans, tasks, today);
    const extraPlan = !unplanned && !future && plans.find((p) =>
      inPlan(p, tasks) && nextLeaves(p, tasks, 1, { unsplitAsLeaf: true }).leaves.length > 0);
    const canContinue = Boolean(future || extraPlan);

    async function advance() {
      if (advancing || useStore.getState().pullNextTask(today) || !extraPlan) return;
      setAdvancing(true);
      try {
        await planDay(extraPlan, today, { extra: true });
      } catch {
        toast.error("下一项暂时没排出来，请重试。");
      } finally {
        setAdvancing(false);
      }
    }

    return (
      <section className="next-action next-action-idle relative flex items-center gap-6">
        {paddle.overlay}
        <div className="flex-1 space-y-2">
          {quip && !allDone && <p role="status" className="text-sm font-bold text-paddle">{quip}</p>}
          <h2 className="text-2xl md:text-3xl font-black tracking-tight leading-tight">
            {unplanned ? "正在排今天的清单…" : allDone ? "今天的都划完了。" : !plans.length ? "还没有目标。" : !planned ? "还没有排进计划的目标。" : "今天没有要做的事。"}
          </h2>
          {allDone && days > 1 && <p className="text-sm text-muted-foreground">连续第 {days} 天。</p>}
          {canContinue && (
            <div className="pt-2">
              <Button variant="paddle" disabled={advancing} onClick={() => void advance()}>
                {advancing ? "正在排下一项…" : "继续做下一项"}
              </Button>
            </div>
          )}
          {!unplanned && !allDone && !canContinue && (
            <Link href="/" className="inline-block text-sm font-semibold text-muted-foreground hover:text-ink">
              {!plans.length ? "去拍板一个目标 →" : !planned ? "去目标页点「排进计划」→" : "看看目标 →"}
            </Link>
          )}
        </div>
        <PaddleMark size={84} className={`hidden sm:block shrink-0 transition-transform ${allDone ? "rotate-[60deg]" : ""} ${paddle.active ? "invisible" : ""}`} />
      </section>
    );
  }

  const plan = plans.find((p) => p.id === task.planId);
  const step = plan && findPath(plan, task.stepId)?.path.at(-1);
  const title = task.title || step?.title || "下一步";
  const description = task.description || step?.description || "";
  const estimate = step?.estimatedDuration || (task.minutes ? `${task.minutes} 分钟` : "");

  function beginFocus(item: NonNullable<typeof task>) {
    if (item.startedAt) return;
    const parent = plans.find(p => p.id === item.planId);
    const node = parent && findPath(parent, item.stepId)?.path.at(-1);
    const name = item.title || node?.title || "下一步";
    const details = item.description || node?.description || "";
    start(item.id);
    setLastQuip("");
    setSession({ taskId: item.id, action: details, endsAt: Date.now() + 25 * 60_000 });
    void fetchFocusAction({ title: name, description: details, started: false })
      .then(action => setSession(current => current?.taskId === item.id ? { ...current, action } : current))
      .catch(() => { /* Keep the task's original instructions. */ });
  }

  function finishTask() {
    const current = useStore.getState().tasks.find(item => item.id === task?.id);
    if (!current || current.done || current.skipped) return;
    toggle(current.id);
    setSession(null);
    const next = nextAction(useStore.getState().tasks, localDate(new Date()));
    if (next && !next.startedAt) beginFocus(next);
    else setLastQuip(paddle.play("stamp"));
  }

  return (
    <section aria-label="今天先做这一件" className="next-action relative">
      {paddle.overlay}
      {focus && <StartScreen key={focus.taskId} focus={focus} title={title}
        onLeave={() => { setSession(null); setLastQuip("按自己的节奏继续，做完后确认即可。"); }}
        onFinish={finishTask} />}
      <p className="workspace-eyebrow text-paddle">
        {task.startedAt ? "正在做" : "今天先做这一件"}
      </p>
      <h2 className="display-title mt-3">{title}</h2>
      <Link href={`/?goal=${task.planId}`} className="mt-4 inline-block text-sm font-semibold text-ink/70 underline decoration-paddle/40 underline-offset-4 hover:text-ink">
        {plan?.goal}
      </Link>
      {estimate && <span className="ml-3 text-sm text-muted-foreground">整项约 {estimate}</span>}
      {focus ? (
        <p className="mt-4 max-w-2xl border-l-2 border-paddle pl-3 text-base font-semibold leading-relaxed">{focus.action}</p>
      ) : (
        description && <p className="mt-4 max-w-2xl text-sm leading-relaxed text-muted-foreground">{description}</p>
      )}
      {!focus && task.acceptance && <p className="mt-2 text-sm text-muted-foreground">完成标准：{task.acceptance}</p>}
      <p role="status" aria-live="polite" className="mt-4 min-h-5 text-sm font-bold text-paddle">{quip}</p>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        {task.startedAt ? (
          <Button variant="paddle" size="lg" onClick={finishTask}><Check /> 确认整项完成</Button>
        ) : (
          <Button variant="paddle" size="lg" onClick={() => beginFocus(task)}>开始行动 · 25 分钟</Button>
        )}
        <CopyTaskPrompt plan={plan} stepId={task.stepId} title={title} description={description} acceptance={task.acceptance} />
      </div>
    </section>
  );
}
