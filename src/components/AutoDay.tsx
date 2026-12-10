"use client";
import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import type { PlanResponse } from "@/features/goals/types";
import { localDate } from "@/lib/goal-data";
import { restDay } from "@/lib/days";
import { getCopy } from "@/lib/i18n";
import { planDay, planJobKey, useJobs } from "@/lib/jobs";
import { useStore } from "@/lib/store";

export { planDay };

/** Auto-plans today's list; rest days stay empty unless asked. */
export function AutoDay({ plan, date, label }: { plan: PlanResponse; date: string; label?: string }) {
  const [note, setNote] = useState("");
  const [rest, setRest] = useState(() => restDay(plan, date));
  const status = useJobs((s) => s.active[planJobKey(plan.id, date)]);
  const language = useStore((s) => s.language);
  const c = getCopy(language).autoDay;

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
        {c.restDay(date === localDate(new Date()))}
        <button onClick={() => setRest(false)} className="ml-2 font-semibold text-ink hover:underline">{c.planAnyway}</button>
      </p>
    );
  }
  return (
    <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
      {note || <><Loader2 size={14} className="animate-spin" /> {status || c.planningFallback(label)}</>}
    </p>
  );
}
