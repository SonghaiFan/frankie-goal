"use client";
import Link from "next/link";
import { Diamond, Undo2, X } from "lucide-react";
import { useStore } from "@/lib/store";
import { localDate } from "@/lib/goal-data";

/** One line after the daily reconcile: what slipped, what followed, what now clashes with a milestone. */
export function SlipNotice() {
  const slip = useStore((s) => s.slip);
  const tasks = useStore((s) => s.tasks);
  const plans = useStore((s) => s.plans);
  const undo = useStore((s) => s.undoSlip);
  const dismiss = useStore((s) => s.dismissSlip);
  const setKind = useStore((s) => s.setStepKind);
  if (!slip || slip.date !== localDate(new Date())) return null;
  const overdue = slip.moves.filter((m) => m.cause === "overdue").length;
  const followed = slip.moves.length - overdue;
  const conflicts = [...new Map(slip.conflicts.map((c) => [c.milestoneId, c])).values()];
  const parts = [
    overdue && `顺延了 ${overdue} 项`,
    followed && `后面 ${followed} 项跟着后移`,
    slip.skipped && `${slip.skipped} 次习惯没做，已补在末尾`,
  ].filter(Boolean);
  if (!parts.length && !conflicts.length) return null;
  return (
    <div role="status" className="space-y-1.5 text-sm">
      {parts.length > 0 && (
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-muted-foreground">
          <span className="font-semibold text-ink">{parts.join("，")}。</span>
          <button onClick={undo} className="inline-flex items-center gap-1 font-semibold hover:text-ink"><Undo2 size={13} /> 撤销</button>
          <button onClick={dismiss} aria-label="知道了" className="hover:text-ink"><X size={13} /></button>
        </p>
      )}
      {conflicts.map((c) => {
        const m = tasks.find((t) => t.id === c.milestoneId);
        const plan = plans.find((p) => p.id === m?.planId);
        const latest = slip.conflicts.filter((x) => x.milestoneId === c.milestoneId).map((x) => x.taskDate).sort().at(-1)!;
        if (!m || !plan) return null;
        return (
          <p key={c.milestoneId} className="flex flex-wrap items-center gap-x-3 gap-y-1 font-semibold text-paddle">
            <span className="inline-flex items-center gap-1"><Diamond size={12} /> {m.title} 前的行动已排到 {latest.slice(5).replace("-", "/")}</span>
            <Link href={`/?goal=${plan.id}`} className="underline underline-offset-4">砍范围 / 加时间</Link>
            <button className="underline underline-offset-4" onClick={() => setKind(m.planId, m.stepId, { kind: "milestone", milestoneDate: latest })}>接受延期</button>
          </p>
        );
      })}
    </div>
  );
}
