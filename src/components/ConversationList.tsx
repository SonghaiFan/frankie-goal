"use client";

import Link from "next/link";
import { ChevronRight, Download, Plus, Trash2 } from "lucide-react";
import type { CoachThread } from "@/features/goals/intake";
import type { PlanResponse } from "@/features/goals/types";
import { coachSay } from "@/lib/coach-feedback";
import { dayItems, inPlan } from "@/lib/days";
import { localDate } from "@/lib/goal-data";
import { getCopy } from "@/lib/i18n";
import { useStore } from "@/lib/store";
import { DataControls, downloadConversation } from "./DataControls";
import { HistoryDetails } from "./History";

export const draftTitle = (thread?: CoachThread) => thread?.brief?.goal || thread?.messages[0]?.text || thread?.draft.trim();

export function ConversationList() {
  const plans = useStore((state) => state.plans);
  const threads = useStore((state) => state.coachThreads);
  const tasks = useStore((state) => state.tasks);
  const language = useStore((state) => state.language);
  const copy = getCopy(language);
  const c = copy.goals;
  const today = localDate(new Date());

  const states = [
    { name: c.states.chat, badge: "chat", href: (id: string) => `/?chat=${id}` },
    { name: c.states.ready, badge: "ready", href: (id: string) => `/?goal=${id}` },
    { name: c.states.active, badge: "active", href: (id: string) => `/?goal=${id}` },
  ] as const;

  function todayNote(goal: PlanResponse) {
    const items = dayItems(tasks, today, goal.id);
    const left = items.filter((task) => !task.done && !task.skipped).length;
    return left ? c.todayLeft(left) : items.length ? c.todayDone : c.todayScheduled;
  }

  const linkedPlanIds = new Set<string>();
  const entries: Array<{ key: string; thread?: CoachThread; goal?: PlanResponse; title: string; state: 0 | 1 | 2; note: string }> =
    threads.flatMap((thread) => {
      const goal = plans.find((item) => item.id === thread.planId);
      if (goal) linkedPlanIds.add(goal.id);
      const title = goal?.goal ?? draftTitle(thread);
      if (!title) return [];
      const state: 0 | 1 | 2 = goal ? (inPlan(goal, tasks) ? 2 : 1) : 0;
      const note = goal ? (state === 2 ? todayNote(goal) : c.clickToStart) : c.clickToContinue;
      return [{ key: thread.id, thread, goal, title, state, note }];
    });

  for (const goal of plans) {
    if (linkedPlanIds.has(goal.id)) continue;
    const state: 0 | 1 | 2 = inPlan(goal, tasks) ? 2 : 1;
    const note = state === 2 ? todayNote(goal) : c.clickToStart;
    entries.push({ key: goal.id, thread: undefined, goal, title: goal.goal, state, note });
  }

  entries.sort((a, b) => b.state - a.state);

  function remove(entry: (typeof entries)[number]) {
    const store = useStore.getState();
    const cur = getCopy(store.language);
    if (entry.goal) {
      const removed = store.deletePlan(entry.goal.id);
      coachSay(cur.goals.deletedGoalToast(entry.title), {
        action: { label: cur.common.undo, run: () => { useStore.getState().restore(removed); coachSay(getCopy(useStore.getState().language).goals.restoredGoalToast(entry.title)); } },
      });
    } else if (entry.thread) {
      const draft = store.deleteThread(entry.thread.id);
      if (draft) coachSay(cur.goals.deletedDraftToast, { action: { label: cur.common.undo, run: () => useStore.getState().saveCoachThread(draft) } });
    }
  }

  return (
    <section aria-labelledby="goals-hub-title" className="goals-hub">
      <header className="goals-hub-head">
        <div>
          <h1 id="goals-hub-title" className="today-title">{c.title}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{c.subtitle}</p>
        </div>
        <Link href="/?chat=new" className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl bg-paddle px-4 text-sm font-bold text-white hover:bg-ink">
          <Plus size={16} aria-hidden /> {c.newGoalBtn}
        </Link>
      </header>

      {entries.length > 0 ? (
        <ul className="goals-hub-list">
          {entries.map((entry) => (
            <li key={entry.key} className="goals-hub-card">
              <Link href={states[entry.state].href(encodeURIComponent(entry.goal?.id ?? entry.thread!.id))} className="goals-hub-link">
                <div className="min-w-0 flex-1">
                  <strong className="goals-hub-card-title">{entry.title}</strong>
                  <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs">
                    <span className="goals-hub-badge" data-kind={states[entry.state].badge}>
                      {states[entry.state].name}
                    </span>
                    <span className="text-muted-foreground">{entry.note}</span>
                  </div>
                </div>
                <ChevronRight size={16} aria-hidden className="shrink-0 text-muted-foreground" />
              </Link>
              <div className="goals-hub-actions">
                {entry.thread && (
                  <button type="button" aria-label={c.exportAria(entry.title)} title={c.exportTitle}
                    onClick={() => downloadConversation(entry.thread!.id)}>
                    <Download size={14} aria-hidden />
                  </button>
                )}
                <button type="button" aria-label={c.deleteAria(entry.title)} title={copy.common.delete} onClick={() => remove(entry)}>
                  <Trash2 size={14} aria-hidden />
                </button>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <div className="today-empty">
          <p className="text-base font-bold">{c.emptyTitle}</p>
          <p className="mt-1 text-sm text-muted-foreground">{c.emptySub}</p>
          <Link href="/?chat=new" className="mt-4 inline-flex h-10 items-center gap-1.5 rounded-xl bg-paddle px-5 text-sm font-bold text-white hover:bg-ink">
            <Plus size={16} aria-hidden /> {c.createFirstBtn}
          </Link>
        </div>
      )}

      <div className="goals-hub-foot">
        <HistoryDetails label={c.historyLabel} />
        <div className="pt-2">
          <DataControls />
        </div>
      </div>
    </section>
  );
}
