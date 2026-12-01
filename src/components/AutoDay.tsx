"use client";
import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import type { PlanResponse } from "@/features/goals/types";
import { fetchSplit } from "@/features/goals/day-client";
import { useStore } from "@/lib/store";
import { localDate } from "@/lib/goal-data";
import { assembleDay, currentChapter, freshBudget, needsPlanning, nextLeaves, restDay, toSteps } from "@/lib/days";

// One plan-and-commit per goal, day and chapter, however many components mount (and React's dev double-mount).
const pending = new Map<string, Promise<string | void>>();

/**
 * Make one goal's list for `date` and write it straight in. Planning is splitting: while the next piece of work is
 * still bigger than an hour, the AI splits it (and the pieces stay in the goal's tree); then the next leaves fill
 * the day. Without AI, a big piece simply goes on the list as it is. Resolves to a note when the AI could not help.
 */
export function planDay(plan: PlanResponse, date: string, onSplit?: (title: string) => void): Promise<string | void> {
  const key = `${plan.id}:${date}:${currentChapter(plan)?.id}`;
  const running = pending.get(key);
  if (running) return running;
  const job = (async () => {
    let note: string | void = undefined;
    const latest = () => useStore.getState().plans.find((p) => p.id === plan.id);
    let leaves = [] as ReturnType<typeof nextLeaves>["leaves"];
    for (let round = 0; round < 6; round++) {
      const p = latest();
      if (!p) return;
      const { tasks, language, splitStep } = useStore.getState();
      const next = nextLeaves(p, tasks, freshBudget(p, tasks, date), { unsplitAsLeaf: Boolean(note) });
      leaves = next.leaves;
      if (!next.blocked) break;
      onSplit?.(next.blocked.title);
      try {
        const drafts = await fetchSplit(p, next.blocked, language);
        splitStep(p.id, next.blocked.id, toSteps(drafts, date, currentChapter(p)?.estimatedDays));
      } catch (e) {
        note = (e as Error).message.includes("OPENROUTER") ? "没连上 AI，大块的关卡先原样放进清单。" : "AI 这次没拆出来，大块的关卡先原样放进清单。";
      }
    }
    const state = useStore.getState();
    const p = latest();
    if (p && needsPlanning(p, state.tasks, date)) state.addDay(p.id, date, assembleDay(p, state.tasks, date, leaves));
    if (note) toast(note);
    return note;
  })();
  pending.set(key, job);
  void job.finally(() => pending.delete(key));
  return job;
}

/**
 * No confirm step: the list appears by itself. If it is not right, 换一版 on the list redoes it.
 * Rest days stay empty unless asked.
 */
export function AutoDay({ plan, date, label }: { plan: PlanResponse; date: string; label?: string }) {
  const [note, setNote] = useState("");
  const [splitting, setSplitting] = useState("");
  const [rest, setRest] = useState(() => restDay(plan, date));
  useEffect(() => {
    if (rest) return;
    let live = true;
    void planDay(plan, date, (t) => { if (live) setSplitting(t); }).then((n) => { if (live && n) setNote(n); });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rest, plan.id, date]);

  if (rest) {
    return (
      <p className="text-sm text-muted-foreground">
        {date === localDate(new Date()) ? "今天" : "明天"}是休息日，板子挂墙上。
        <button onClick={() => setRest(false)} className="ml-2 font-semibold text-ink hover:underline">也排一点</button>
      </p>
    );
  }
  return (
    <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
      {note || <><Loader2 size={14} className="animate-spin" /> {splitting ? `在把「${splitting}」拆到一小时以内` : `在排${label ?? "今天"}要做的事`}</>}
    </p>
  );
}
