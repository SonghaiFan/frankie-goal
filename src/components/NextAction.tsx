"use client";
import { useState } from "react";
import Link from "next/link";
import { useStore } from "@/lib/store";
import { localDate } from "@/lib/goal-data";
import { nextAction } from "@/lib/next-action";
import { Button } from "./ui/button";
import { PaddleMark, usePaddle } from "./Paddle";

export function NextAction() {
  const tasks = useStore((s) => s.tasks), plans = useStore((s) => s.plans);
  const start = useStore((s) => s.startTask), toggle = useStore((s) => s.toggleTask);
  const [focusedId, setFocusedId] = useState<string | null>(null);
  const [paused, setPaused] = useState<string | null>(null);
  const [lastQuip, setLastQuip] = useState("");
  const paddle = usePaddle();
  const [shake, setShake] = useState(0);
  const task = nextAction(tasks, localDate(new Date()));
  const focused = task && focusedId === task.id;

  if (!tasks.length) return (
    <section className="paddle-card rounded-2xl border bg-white p-5 pl-7 md:p-7 md:pl-9 flex items-center gap-5">
      <div className="space-y-2 flex-1">
        <h2 className="text-xl font-bold">先找到一个能开始的小行动</h2>
        <p className="text-sm text-muted-foreground">不需要先规划好全部时间。写下一个目标，先试行一小段。板子闲着也是闲着。</p>
        <Link href="/" className="underline underline-offset-4 decoration-paddle text-sm font-medium">选择一个目标</Link>
      </div>
      <PaddleMark size={72} className="hidden sm:block shrink-0 opacity-90" />
    </section>
  );
  if (!task) return (
    <section className="paddle-card rounded-2xl border bg-white p-5 pl-7 md:p-7 md:pl-9 flex items-center gap-5">
      {paddle.overlay}
      <div className="space-y-2 flex-1">
        {lastQuip && <p role="status" className="text-sm font-semibold text-paddle">{lastQuip}</p>}
        <h2 className="text-xl font-bold">现在可以停一停</h2>
        <p className="text-sm text-muted-foreground">{tasks.every((t) => t.done) ? "本期安排的行动已经做完。可以休息，待安排的目标工作会保留，准备好后再规划下一期。板子挂在墙上，今天没它的事。" : "现在没有已到开始日期且前置条件满足的行动。可以查看后续安排，不必提前赶进度。"}</p>
        <Link href="/" className="underline underline-offset-4 decoration-paddle text-sm font-medium">需要时再调整目标</Link>
      </div>
      <PaddleMark size={72} className={`hidden sm:block shrink-0 opacity-80 ${paddle.active ? "invisible" : ""}`} />
    </section>
  );

  const plan = plans.find((p) => p.id === task.planId);
  const title = task.title || plan?.phases.flatMap((p) => p.steps).find((s) => s.id === task.stepId)?.title || "下一步";
  return <section aria-label="今天先做这一件" key={shake} className={`paddle-card rounded-2xl border border-ink/15 bg-white p-5 pl-7 md:p-7 md:pl-9 space-y-4 ${shake ? "slap-shake" : ""}`}>
    {paddle.overlay}
    <p className="text-xs font-semibold uppercase tracking-widest text-paddle">{focused ? "这一会儿，只做这一件" : "今天先做这一件"}</p>
    <h2 className="text-2xl md:text-3xl font-extrabold pr-28">{title}</h2>
    <p className="text-sm text-muted-foreground">{task.startedAt ? "你已经开始过，可以从这里接着做。" : "先投入 5 分钟就好，不必一次完成。"} 间断不会清空已经完成的进度。</p>
    {focused ? <div className="space-y-3 text-sm"><p>{task.description || "先打开需要的材料，做出一个小的实际动作。"}</p>{task.acceptance && <p>完成时检查：{task.acceptance}</p>}<p className="text-muted-foreground">做一点后，你可以继续，也可以停下；开始不等于完成，不会自动勾选任务。</p></div> : <details className="text-sm"><summary className="cursor-pointer">查看做法与完成标准</summary><p className="mt-2">{task.description}</p><p>{task.acceptance}</p></details>}
    <p role="status" aria-live="polite" className="text-sm font-semibold text-paddle min-h-5">{paddle.quip || lastQuip}</p>
    {paused && !paddle.active && <p className="text-sm">这次先到这里。开始记录已保存，下次可以接着做。</p>}
    <div className="flex flex-wrap gap-3">
      {!focused ? <Button variant="paddle" size="lg" className="px-6" onClick={() => { start(task.id); setFocusedId(task.id); setPaused(null); setShake((n) => n + 1); setLastQuip(paddle.play("swat")); }}>{task.startedAt ? "再做 5 分钟" : "先做 5 分钟"}</Button> : <>
        <Button variant="paddle" size="lg" className="px-6" onClick={() => { toggle(task.id); setFocusedId(null); setPaused(null); setLastQuip(paddle.play("stamp")); }}>这项已完成</Button>
        <Button variant="outline" size="lg" onClick={() => { setFocusedId(null); setPaused(task.id); setLastQuip(paddle.play("hang")); }}>今天先到这里</Button>
      </>}
      <Link className="text-sm underline underline-offset-4 self-center text-muted-foreground" href={`/?goal=${task.planId}`}>需要时再调整计划</Link>
    </div>
  </section>;
}
