"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Check } from "lucide-react";
import { useStore } from "@/lib/store";
import { localDate } from "@/lib/goal-data";
import { nextAction } from "@/lib/next-action";
import { inPlan, needsPlanning, streak } from "@/lib/days";
import { Button } from "./ui/button";
import { PaddleMark, usePaddle } from "./Paddle";

/**
 * Today's one thing. No card: a red kicker, a big title, one red button.
 * Starting, finishing and stopping are expressed by the paddle, not by prose.
 */
/** The promise of "先做 5 分钟", kept: a quiet countdown, then permission to stop. */
function FiveMinutes() {
  const [start] = useState(() => Date.now());
  const [now, setNow] = useState(start);
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);
  const left = Math.max(0, 300 - Math.floor((now - start) / 1000));
  if (!left) return <span className="ml-2 normal-case tracking-normal text-ink">· 5 分钟到了。想停就停，想做就接着做。</span>;
  return <span className="ml-2 tabular-nums">· {Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}</span>;
}

export function NextAction() {
  const tasks = useStore((s) => s.tasks), plans = useStore((s) => s.plans);
  const start = useStore((s) => s.startTask), toggle = useStore((s) => s.toggleTask);
  const [focusedId, setFocusedId] = useState<string | null>(null);
  const [lastQuip, setLastQuip] = useState("");
  const [shake, setShake] = useState(0);
  const paddle = usePaddle();
  const task = nextAction(tasks, localDate(new Date()));
  const focused = task && focusedId === task.id;
  const quip = paddle.quip || lastQuip;

  if (!task) {
    const today = localDate(new Date());
    const unplanned = plans.some((p) => needsPlanning(p, tasks, today));
    const planned = plans.some((p) => inPlan(p, tasks));
    const todays = tasks.filter((t) => t.date === today);
    const allDone = !unplanned && todays.length > 0 && todays.every((t) => t.done || t.skipped);
    const days = streak(tasks, today);
    return (
      <section className="relative flex items-center gap-6">
        {paddle.overlay}
        <div className="flex-1 space-y-2">
          {quip && !allDone && <p role="status" className="text-sm font-bold text-paddle">{quip}</p>}
          <h2 className="text-2xl md:text-4xl font-extrabold tracking-tight">
            {unplanned ? "正在排今天的清单…" : allDone ? "今天的都划完了。" : !plans.length ? "还没有目标。" : !planned ? "还没有排进计划的目标。" : "今天没有要做的事。"}
          </h2>
          {allDone && (
            <p className="text-sm text-muted-foreground">
              {days > 1 ? `连续第 ${days} 天。` : "第一天，开张。"}明天的清单在下面，明天打开直接做。
            </p>
          )}
          {!unplanned && !allDone && (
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
  const title = task.title || plan?.phases.flatMap((p) => p.steps).find((s) => s.id === task.stepId)?.title || "下一步";
  return (
    <section aria-label="今天先做这一件" key={shake} className={`relative ${shake ? "slap-shake" : ""}`}>
      {paddle.overlay}
      <p className="text-xs font-bold uppercase tracking-widest text-paddle">
        {focused ? <>只做这一件 <FiveMinutes key={task.id} /></> : "今天先做这一件"}
      </p>
      <h2 className="mt-2 pr-24 text-3xl md:text-5xl font-extrabold tracking-tight leading-[1.1]">{title}</h2>
      <Link href={`/?goal=${task.planId}`} className="mt-2 inline-block text-sm text-muted-foreground hover:text-ink">
        {plan?.goal}
      </Link>
      {(focused || task.description) && (
        <div className={`mt-4 max-w-2xl space-y-2 text-sm leading-relaxed ${focused ? "text-ink" : "text-muted-foreground line-clamp-2"}`}>
          {task.description && <p>{task.description}</p>}
          {focused && task.acceptance && (
            <p className="flex gap-2 font-medium"><Check size={16} className="mt-0.5 shrink-0 text-paddle" />{task.acceptance}</p>
          )}
        </div>
      )}
      <p role="status" aria-live="polite" className="mt-4 min-h-5 text-sm font-bold text-paddle">{quip}</p>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        {!focused ? (
          <Button variant="paddle" size="lg" className="px-7"
            onClick={() => { start(task.id); setFocusedId(task.id); setShake((n) => n + 1); setLastQuip(paddle.play("swat")); }}>
            {task.startedAt ? "再做 5 分钟" : "先做 5 分钟"}
          </Button>
        ) : (
          <>
            <Button variant="paddle" size="lg" className="px-7"
              onClick={() => { toggle(task.id); setFocusedId(null); setLastQuip(paddle.play("stamp")); }}>
              <Check /> 做完了
            </Button>
            <Button variant="ghost" size="lg"
              onClick={() => { setFocusedId(null); setLastQuip(paddle.play("hang")); }}>
              先到这里
            </Button>
          </>
        )}
      </div>
    </section>
  );
}
