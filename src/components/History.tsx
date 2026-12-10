"use client";
import { useMemo, useState } from "react";
import { CalendarDays, Check, ChevronDown, ChevronRight, Repeat } from "lucide-react";
import { endOfWeek, format, getISOWeek, startOfQuarter, startOfWeek } from "date-fns";
import { useStore } from "@/lib/store";
import { localDate, parseLocalDate, type ScheduledTask } from "@/lib/goal-data";
import { taskTitle } from "@/lib/days";
import { getCopy } from "@/lib/i18n";

interface Node { key: string; label: string; sub?: string; isToday?: boolean; dates: string[]; children: Node[]; level: "q" | "m" | "w" | "d" }

/** Track record for one goal: quarter → month → week → day, only where something happened. Read-only. */
export function History({ planId }: { planId?: string }) {
  const all = useStore((s) => s.tasks), plans = useStore((s) => s.plans);
  const language = useStore((s) => s.language);
  const c = getCopy(language).history;
  const tasks = useMemo(() => planId ? all.filter((t) => t.planId === planId) : all, [all, planId]);
  const today = localDate(new Date());
  const completed = useMemo(() => tasks.filter(t => t.done && !t.skipped && t.date <= today), [tasks, today]);

  const tree = useMemo(() => {
    const days = [...new Set(completed.map(t => t.date))].sort().reverse();
    const byKey = new Map<string, Node>();
    const roots: Node[] = [];
    const node = (parent: Node[] | null, key: string, make: () => Omit<Node, "children" | "dates" | "key">) => {
      let n = byKey.get(key);
      if (!n) { n = { key, ...make(), dates: [], children: [] }; byKey.set(key, n); (parent ?? roots).push(n); }
      return n;
    };
    for (const day of days) {
      const d = parseLocalDate(day);
      const q = node(null, `q-${format(startOfQuarter(d), "yyyyMM")}`, () => ({ level: "q", label: `${d.getFullYear()} Q${Math.floor(d.getMonth() / 3) + 1}` }));
      const m = node(q.children, `m-${format(d, "yyyyMM")}`, () => ({ level: "m", label: c.monthLabel(d.getMonth()) }));
      const ws = startOfWeek(d, { weekStartsOn: 1 });
      const w = node(m.children, `w-${format(d, "yyyyMM")}-${format(ws, "yyyyMMdd")}`, () => ({ level: "w", label: c.weekLabel(getISOWeek(d)), sub: `${format(ws, "M/d")}–${format(endOfWeek(d, { weekStartsOn: 1 }), "M/d")}` }));
      const isToday = day === today;
      const dn = node(w.children, `d-${day}`, () => ({ level: "d", isToday, label: c.dayLabel(d, isToday), sub: c.daySub(d.getDay()) }));
      for (const n of [q, m, w, dn]) n.dates.push(day);
    }
    return roots;
  }, [completed, today, c]);

  // The newest day starts open, including when the first completion arrives after mount.
  const [selected, setSelected] = useState<Set<string> | null>(null);
  const first = tree[0], month = first?.children[0], week = month?.children[0];
  const initial = new Set([first?.key, month?.key, week?.key, week?.children[0]?.key].filter(key => key !== undefined));
  const open = selected ?? initial;
  const toggle = (key: string) => setSelected(s => {
    const next = new Set(s ?? initial);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    return next;
  });

  if (!tree.length) return <p className="text-sm text-muted-foreground">{c.empty}</p>;

  const counts = (dates: string[]) => {
    const set = new Set(dates);
    const inside = tasks.filter((t) => set.has(t.date) && !t.skipped);
    return { done: inside.filter((t) => t.done).length, total: inside.length };
  };
  const style = { q: "text-xl font-extrabold tracking-tight", m: "text-base font-bold", w: "text-sm font-semibold", d: "text-sm tabular-nums" };

  const render = (n: Node) => {
    const isOpen = open.has(n.key);
    const cnt = counts(n.dates);
    return (
      <li key={n.key} className={n.level === "q" ? "" : "ml-1 border-l border-ink/10 pl-5"}>
        <button type="button" onClick={() => toggle(n.key)} aria-expanded={isOpen}
          className="-mx-2 flex w-full items-baseline gap-3 rounded-lg px-2 py-1.5 text-left hover:bg-white/70">
          <ChevronRight size={14} aria-hidden className={`shrink-0 self-center text-muted-foreground transition-transform ${isOpen ? "rotate-90" : ""}`} />
          <span className={`${style[n.level]} ${n.isToday ? "text-paddle" : ""}`}>{n.label}</span>
          {n.sub && <span className="text-xs tabular-nums text-muted-foreground">{n.sub}</span>}
          {cnt.total > 0 && <span className="ml-auto shrink-0 text-xs tabular-nums text-muted-foreground" title={c.ratioTitle}>{cnt.done}/{cnt.total}</span>}
        </button>
        {isOpen && n.level === "d" && <DayRecord tasks={completed.filter(t => t.date === n.dates[0])} plans={plans} />}
        {isOpen && n.children.length > 0 && <ul className="pb-1">{n.children.map(render)}</ul>}
      </li>
    );
  };
  return <ul className="space-y-3">{tree.map(render)}</ul>;
}

function DayRecord({ tasks, plans }: { tasks: ScheduledTask[]; plans: ReturnType<typeof useStore.getState>["plans"] }) {
  const language = useStore((s) => s.language);
  const c = getCopy(language).history;
  const groups = [...new Set(tasks.map((t) => t.planId))];
  return (
    <div className="mb-2 ml-6 space-y-2">
      {groups.map((planId) => (
        <div key={planId}>
          <p className="text-xs text-muted-foreground">{plans.find((p) => p.id === planId)?.goal ?? c.deletedGoal}</p>
          <ul className="space-y-0.5">
            {tasks.filter((t) => t.planId === planId).sort((a, b) => (a.order ?? 0) - (b.order ?? 0)).map((t) => (
              <li key={t.id} className="flex items-center gap-2 text-sm">
                <Check size={13} className="shrink-0 text-paddle" />
                {t.seriesId && <Repeat size={12} className="shrink-0 text-paddle" />}
                <span>{taskTitle(t, plans, language)}</span>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

export function HistoryDetails({ planId, label, className = "plan-history" }: { planId?: string; label?: string; className?: string }) {
  const language = useStore((s) => s.language);
  const resolvedLabel = label ?? getCopy(language).history.defaultLabel;
  return (
    <details className={`${className} group/cal`}>
      <summary className="plan-history-summary">
        <CalendarDays size={15} aria-hidden /> {resolvedLabel}
        <ChevronDown size={14} aria-hidden className="ml-auto transition-transform group-open/cal:rotate-180" />
      </summary>
      <div className="mt-4">
        <History key={planId ?? "all"} planId={planId} />
      </div>
    </details>
  );
}
