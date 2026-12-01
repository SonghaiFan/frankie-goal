"use client";
import { useEffect, useState } from "react";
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

function FiveMinutes() {
  const [start] = useState(() => Date.now());
  const [now, setNow] = useState(start);
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);
  const left = Math.max(0, 300 - Math.floor((now - start) / 1000));
  if (!left) return <span role="status" className="ml-2 normal-case tracking-normal text-ink">· 5 分钟到了，任务进度保留。</span>;
  return <span className="ml-2 tabular-nums">· {Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}</span>;
}

export function NextAction() {
  const tasks = useStore((s) => s.tasks), plans = useStore((s) => s.plans);
  const start = useStore((s) => s.startTask), toggle = useStore((s) => s.toggleTask);
  const [session, setSession] = useState<{ taskId: string; action: string } | null>(null);
  const [preparing, setPreparing] = useState(false);
  const [advancing, setAdvancing] = useState(false);
  const [lastQuip, setLastQuip] = useState("");
  const [shake, setShake] = useState(0);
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
      <section className="relative flex items-center gap-6">
        {paddle.overlay}
        <div className="flex-1 space-y-2">
          {quip && !allDone && <p role="status" className="text-sm font-bold text-paddle">{quip}</p>}
          <h2 className="text-2xl md:text-4xl font-extrabold tracking-tight">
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

  async function beginFocus() {
    if (!task || preparing) return;
    setPreparing(true);
    try {
      const fallback = task.startedAt
        ? "打开上次的记录，从停下的位置接着做一小项，留下一个可见的结果。"
        : "按任务说明选最小的一项，先做出第一条记录、第一版草稿或第一次尝试。";
      const action = await fetchFocusAction({ title, description, started: Boolean(task.startedAt) }).catch(() => fallback);
      const current = nextAction(useStore.getState().tasks, localDate(new Date()));
      if (current?.id !== task.id) return;
      start(task.id);
      setSession({ taskId: task.id, action });
      setShake((n) => n + 1);
      setLastQuip(paddle.play("swat"));
    } finally {
      setPreparing(false);
    }
  }

  return (
    <section aria-label="今天先做这一件" key={shake} className={`relative ${shake ? "slap-shake" : ""}`}>
      {paddle.overlay}
      <p className="text-xs font-bold uppercase tracking-widest text-paddle">
        {focus ? <>这 5 分钟 <FiveMinutes key={task.id} /></> : "今天先做这一件"}
      </p>
      <h2 className="mt-2 pr-24 text-3xl md:text-5xl font-extrabold tracking-tight leading-[1.1]">{title}</h2>
      <Link href={`/?goal=${task.planId}`} className="mt-2 inline-block text-sm text-muted-foreground hover:text-ink">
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
        {focus ? (
          <Button variant="paddle" size="lg"
            onClick={() => { setSession(null); setLastQuip(paddle.play("hang", "这轮专注结束，整项任务还在清单里。")); }}>
            结束这轮专注
          </Button>
        ) : (
          <>
            <Button variant="paddle" size="lg" className="px-7" disabled={preparing} onClick={() => void beginFocus()}>
              {preparing ? "正在提取起步动作…" : task.startedAt ? "再做 5 分钟" : "先做 5 分钟"}
            </Button>
            {task.startedAt && (
              <Button variant="ghost" size="lg" disabled={preparing}
                onClick={() => { toggle(task.id); setSession(null); setLastQuip(paddle.play("stamp")); }}>
                <Check /> 标记整项完成
              </Button>
            )}
          </>
        )}
      </div>
    </section>
  );
}
