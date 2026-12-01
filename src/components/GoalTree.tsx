"use client";
import { useMemo, useState } from "react";
import { ChevronRight, X } from "lucide-react";
import type { PlanResponse } from "@/features/goals/types";

/**
 * Goals as the rabbit hole they are: each breakdown hangs under the goal it came from.
 * Ancestors of the open goal unfold automatically; a guide line shows depth.
 */

export function childrenOf(plans: PlanResponse[]) {
  const ids = new Set(plans.map((p) => p.id));
  const map = new Map<string | null, PlanResponse[]>();
  for (const p of plans) {
    const parent = p.parentId && ids.has(p.parentId) ? p.parentId : null;
    map.set(parent, [...(map.get(parent) ?? []), p]);
  }
  // Children follow the order of the steps they break down.
  for (const [parentId, list] of map) {
    if (!parentId) continue;
    const order = plans.find((p) => p.id === parentId)?.phases.flatMap((ph) => ph.steps.map((s) => s.id)) ?? [];
    list.sort((a, b) => order.indexOf(a.parentStepId ?? "") - order.indexOf(b.parentStepId ?? ""));
  }
  return map;
}

export function ancestorsOf(plans: PlanResponse[], id: string | null) {
  const chain: PlanResponse[] = [];
  let cur = plans.find((p) => p.id === id);
  const seen = new Set<string>();
  while (cur?.parentId && !seen.has(cur.parentId)) {
    seen.add(cur.parentId);
    const parent = plans.find((p) => p.id === cur!.parentId);
    if (!parent) break;
    chain.unshift(parent);
    cur = parent;
  }
  return chain;
}

export function GoalTree({
  plans,
  activeId,
  disabled,
  onSelect,
  onDelete,
}: {
  plans: PlanResponse[];
  activeId: string | null;
  disabled?: boolean;
  onSelect: (id: string) => void;
  onDelete: (plan: PlanResponse) => void;
}) {
  const tree = useMemo(() => childrenOf(plans), [plans]);
  const path = useMemo(() => new Set(ancestorsOf(plans, activeId).map((p) => p.id)), [plans, activeId]);
  const [toggled, setToggled] = useState<Record<string, boolean>>({});

  const isOpen = (id: string) => toggled[id] ?? (path.has(id) || id === activeId);

  function render(plan: PlanResponse, depth: number) {
    const kids = tree.get(plan.id) ?? [];
    const open = isOpen(plan.id);
    const active = plan.id === activeId;
    const onPath = path.has(plan.id);
    return (
      <li key={plan.id}>
        <div className="group relative flex items-start">
          {active && <span aria-hidden="true" className="absolute -left-[10px] top-1.5 bottom-1.5 w-[3px] rounded-full bg-paddle" />}
          {kids.length > 0 ? (
            <button
              type="button"
              aria-label={open ? `收起 ${plan.goal}` : `展开 ${plan.goal}`}
              aria-expanded={open}
              onClick={() => setToggled((t) => ({ ...t, [plan.id]: !open }))}
              className="mt-[9px] grid h-4 w-4 shrink-0 place-items-center rounded text-muted-foreground hover:text-ink"
            >
              <ChevronRight size={13} className={`transition-transform ${open ? "rotate-90" : ""}`} />
            </button>
          ) : (
            <span className="w-4 shrink-0" />
          )}
          <button
            disabled={disabled}
            aria-current={active ? "true" : undefined}
            onClick={() => onSelect(plan.id)}
            className={`flex-1 rounded-lg py-1.5 pl-1.5 pr-1 text-left leading-snug break-words ${
              depth === 0 ? "text-sm" : "text-[13px]"
            } ${active ? "font-bold text-ink" : onPath ? "font-semibold text-ink/80" : "text-muted-foreground hover:text-ink"}`}
          >
            {plan.goal}
            {!open && kids.length > 0 && <span className="ml-1.5 text-[11px] font-semibold tabular-nums text-paddle">{kids.length}</span>}
          </button>
          <button
            disabled={disabled}
            aria-label={`删除目标 ${plan.goal}`}
            title="删除"
            className="mt-1.5 px-1 text-muted-foreground opacity-0 group-hover:opacity-100 focus:opacity-100 hover:text-paddle"
            onClick={() => onDelete(plan)}
          >
            <X size={13} />
          </button>
        </div>
        {open && kids.length > 0 && (
          <ul className="ml-[7px] border-l border-ink/15 pl-2">{kids.map((k) => render(k, depth + 1))}</ul>
        )}
      </li>
    );
  }

  return <ul className="space-y-0.5">{(tree.get(null) ?? []).map((p) => render(p, 0))}</ul>;
}

/** Where you are in the hole: every ancestor is a step back up. */
export function GoalTrail({ plans, id, disabled, onSelect }: { plans: PlanResponse[]; id: string; disabled?: boolean; onSelect: (id: string) => void }) {
  const chain = ancestorsOf(plans, id);
  if (!chain.length) return null;
  return (
    <nav aria-label="所在层级" className="flex flex-wrap items-center gap-x-1 gap-y-1 text-sm">
      {chain.map((p) => (
        <span key={p.id} className="inline-flex items-center gap-1">
          <button disabled={disabled} onClick={() => onSelect(p.id)} className="max-w-[16rem] truncate text-muted-foreground hover:text-ink">
            {p.goal}
          </button>
          <ChevronRight size={13} className="text-paddle" aria-hidden="true" />
        </span>
      ))}
      <span className="ml-1 rounded-full bg-paddle-soft px-2 py-0.5 text-[11px] font-bold tabular-nums text-paddle" title="拆解深度">
        第 {chain.length + 1} 层
      </span>
    </nav>
  );
}
