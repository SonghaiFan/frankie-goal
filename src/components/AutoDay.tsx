"use client";
import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import type { PlanResponse } from "@/features/goals/types";
import { localDate } from "@/lib/goal-data";
import { restDay } from "@/lib/days";
import { planDay, planJobKey, useJobs } from "@/lib/jobs";

export { planDay };

/** Auto-plans today's list; rest days stay empty unless asked. */
export function AutoDay({ plan, date, label }: { plan: PlanResponse; date: string; label?: string }) {
  const [note, setNote] = useState("");
  const [rest, setRest] = useState(() => restDay(plan, date));
  const status = useJobs((s) => s.active[planJobKey(plan.id, date)]);

  useEffect(() => {
    if (rest) return;
    let live = true;
    void planDay(plan, date).then((n) => { if (live && n) setNote(n); });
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
      {note || <><Loader2 size={14} className="animate-spin" /> {status || `在排${label ?? "今天"}要做的事`}</>}
    </p>
  );
}
