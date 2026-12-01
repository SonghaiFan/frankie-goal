"use client";
import { useMemo, useState } from "react";
import { Check, ChevronRight, Repeat } from "lucide-react";
import { endOfWeek, format, getISOWeek, startOfQuarter, startOfWeek } from "date-fns";
import { useStore } from "@/lib/store";
import { localDate, parseLocalDate, type ScheduledTask } from "@/lib/goal-data";
import { findStep } from "@/lib/scheduler";

const WEEK = ["日", "一", "二", "三", "四", "五", "六"];

interface Node { key: string; label: string; sub?: string; dates: string[]; children: Node[]; level: "q" | "m" | "w" | "d" }

/** 做过的: quarter → month → week → day, only where something happened. Read-only. */
export function History() {
  const tasks = useStore((s) => s.tasks), plans = useStore((s) => s.plans);
  const today = localDate(new Date());

  const tree = useMemo(() => {
    const days = [...new Set(tasks.filter((t) => t.date <= today).map((t) => t.date))].sort().reverse();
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
      const m = node(q.children, `m-${format(d, "yyyyMM")}`, () => ({ level: "m", label: `${d.getMonth() + 1}月` }));
      const ws = startOfWeek(d, { weekStartsOn: 1 });
      const w = node(m.children, `w-${format(d, "yyyyMM")}-${format(ws, "yyyyMMdd")}`, () => ({ level: "w", label: `第 ${getISOWeek(d)} 周`, sub: `${format(ws, "M/d")}–${format(endOfWeek(d, { weekStartsOn: 1 }), "M/d")}` }));
      const dn = node(w.children, `d-${day}`, () => ({ level: "d", label: day === today ? "今天" : `${d.getMonth() + 1}/${d.getDate()}`, sub: `周${WEEK[d.getDay()]}` }));
      for (const n of [q, m, w, dn]) n.dates.push(day);
    }
    return roots;
  }, [tasks, today]);

  // The newest week starts open.
  const [open, setOpen] = useState<Set<string>>(() => {
    const first = tree[0], month = first?.children[0], week = month?.children[0];
    return new Set([first?.key, month?.key, week?.key, week?.children[0]?.key].filter(Boolean) as string[]);
  });
  const toggle = (key: string) => setOpen((s) => { const n = new Set(s); if (n.has(key)) n.delete(key); else n.add(key); return n; });

  if (!tree.length) return <p className="text-sm text-muted-foreground">还没有做过的事。划掉第一项，这里就开始记了。</p>;

  const counts = (dates: string[]) => {
    const set = new Set(dates);
    const inside = tasks.filter((t) => set.has(t.date) && !t.skipped);
    return { done: inside.filter((t) => t.done).length, total: inside.length };
  };
  const style = { q: "text-xl font-extrabold tracking-tight", m: "text-base font-bold", w: "text-sm font-semibold", d: "text-sm tabular-nums" };

  const render = (n: Node) => {
    const isOpen = open.has(n.key);
    const c = counts(n.dates);
    return (
      <li key={n.key} className={n.level === "q" ? "" : "ml-1 border-l border-ink/10 pl-5"}>
        <button type="button" onClick={() => toggle(n.key)} aria-expanded={isOpen}
          className="-mx-2 flex w-full items-baseline gap-3 rounded-lg px-2 py-1.5 text-left hover:bg-white/70">
          <ChevronRight size={14} aria-hidden className={`shrink-0 self-center text-muted-foreground transition-transform ${isOpen ? "rotate-90" : ""}`} />
          <span className={`${style[n.level]} ${n.label === "今天" ? "text-paddle" : ""}`}>{n.label}</span>
          {n.sub && <span className="text-xs tabular-nums text-muted-foreground">{n.sub}</span>}
          {c.total > 0 && <span className="ml-auto shrink-0 text-xs tabular-nums text-muted-foreground" title="做完 / 排了">{c.done}/{c.total}</span>}
        </button>
        {isOpen && n.level === "d" && <DayRecord tasks={tasks.filter((t) => t.date === n.dates[0])} plans={plans} />}
        {isOpen && n.children.length > 0 && <ul className="pb-1">{n.children.map(render)}</ul>}
      </li>
    );
  };
  return <ul className="space-y-3">{tree.map(render)}</ul>;
}

function DayRecord({ tasks, plans }: { tasks: ScheduledTask[]; plans: ReturnType<typeof useStore.getState>["plans"] }) {
  const groups = [...new Set(tasks.map((t) => t.planId))];
  return (
    <div className="mb-2 ml-6 space-y-2">
      {groups.map((planId) => (
        <div key={planId}>
          <p className="text-xs text-muted-foreground">{plans.find((p) => p.id === planId)?.goal ?? "已删除的目标"}</p>
          <ul className="space-y-0.5">
            {tasks.filter((t) => t.planId === planId).sort((a, b) => (a.order ?? 0) - (b.order ?? 0)).map((t) => (
              <li key={t.id} className={`flex items-center gap-2 text-sm ${t.done ? "" : "text-muted-foreground"}`}>
                {t.done ? <Check size={13} className="shrink-0 text-paddle" /> : <span className="h-3 w-3 shrink-0 rounded-full border border-ink/25" />}
                {t.seriesId && <Repeat size={12} className="shrink-0 text-paddle" />}
                <span className={t.skipped ? "line-through" : ""}>{t.title || findStep(plans, t.planId, t.stepId)?.step.title || "未命名"}</span>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}
