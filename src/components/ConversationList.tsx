"use client";

import Link from "next/link";
import { ChevronRight, Download, Plus, Trash2 } from "lucide-react";
import type { CoachThread } from "@/features/goals/intake";
import type { PlanResponse } from "@/features/goals/types";
import { coachSay } from "@/lib/coach-feedback";
import { dayItems, inPlan } from "@/lib/days";
import { localDate } from "@/lib/goal-data";
import { useStore } from "@/lib/store";
import { DataControls, downloadConversation } from "./DataControls";
import { HistoryDetails } from "./History";

export const draftTitle = (thread?: CoachThread) => thread?.brief?.goal || thread?.messages[0]?.text || thread?.draft.trim();

const STATES = [
  { name: "聊到一半", badge: "chat", href: (id: string) => `/?chat=${id}` },
  { name: "待开始", badge: "ready", href: (id: string) => `/?goal=${id}` },
  { name: "进行中", badge: "active", href: (id: string) => `/?goal=${id}` },
] as const;

export function ConversationList() {
  const plans = useStore((state) => state.plans);
  const threads = useStore((state) => state.coachThreads);
  const tasks = useStore((state) => state.tasks);
  const today = localDate(new Date());

  function todayNote(goal: PlanResponse) {
    const items = dayItems(tasks, today, goal.id);
    const left = items.filter((task) => !task.done && !task.skipped).length;
    return left ? `今日剩 ${left} 项` : items.length ? "今日已完成" : "已排进今天";
  }

  const linkedPlanIds = new Set<string>();
  const entries: Array<{ key: string; thread?: CoachThread; goal?: PlanResponse; title: string; state: 0 | 1 | 2; note: string }> =
    threads.flatMap((thread) => {
      const goal = plans.find((item) => item.id === thread.planId);
      if (goal) linkedPlanIds.add(goal.id);
      const title = goal?.goal ?? draftTitle(thread);
      if (!title) return [];
      const state: 0 | 1 | 2 = goal ? (inPlan(goal, tasks) ? 2 : 1) : 0;
      const note = goal ? (state === 2 ? todayNote(goal) : "点进去确认并开始执行") : "点进去继续聊";
      return [{ key: thread.id, thread, goal, title, state, note }];
    });

  for (const goal of plans) {
    if (linkedPlanIds.has(goal.id)) continue;
    const state: 0 | 1 | 2 = inPlan(goal, tasks) ? 2 : 1;
    const note = state === 2 ? todayNote(goal) : "点进去确认并开始执行";
    entries.push({ key: goal.id, thread: undefined, goal, title: goal.goal, state, note });
  }

  entries.sort((a, b) => b.state - a.state);

  function remove(entry: (typeof entries)[number]) {
    const store = useStore.getState();
    if (entry.goal) {
      const removed = store.deletePlan(entry.goal.id);
      coachSay(`已删除「${entry.title}」和它的对话。`, {
        action: { label: "撤销", run: () => { useStore.getState().restore(removed); coachSay(`已恢复「${entry.title}」。`); } },
      });
    } else if (entry.thread) {
      const draft = store.deleteThread(entry.thread.id);
      if (draft) coachSay("已删除这段对话。", { action: { label: "撤销", run: () => useStore.getState().saveCoachThread(draft) } });
    }
  }

  return (
    <section aria-labelledby="goals-hub-title" className="goals-hub">
      <header className="goals-hub-head">
        <div>
          <h1 id="goals-hub-title" className="today-title">我的目标</h1>
          <p className="mt-1 text-sm text-muted-foreground">点进任意目标查看拆解，或新建一个目标。</p>
        </div>
        <Link href="/?chat=new" className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl bg-paddle px-4 text-sm font-bold text-white hover:bg-ink">
          <Plus size={16} aria-hidden /> 新建目标
        </Link>
      </header>

      {entries.length > 0 ? (
        <ul className="goals-hub-list">
          {entries.map((entry) => (
            <li key={entry.key} className="goals-hub-card">
              <Link href={STATES[entry.state].href(encodeURIComponent(entry.goal?.id ?? entry.thread!.id))} className="goals-hub-link">
                <div className="min-w-0 flex-1">
                  <strong className="goals-hub-card-title">{entry.title}</strong>
                  <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs">
                    <span className="goals-hub-badge" data-kind={STATES[entry.state].badge}>
                      {STATES[entry.state].name}
                    </span>
                    <span className="text-muted-foreground">{entry.note}</span>
                  </div>
                </div>
                <ChevronRight size={16} aria-hidden className="shrink-0 text-muted-foreground" />
              </Link>
              <div className="goals-hub-actions">
                {entry.thread && (
                  <button type="button" aria-label={`导出 ${entry.title}`} title="导出对话"
                    onClick={() => downloadConversation(entry.thread!.id)}>
                    <Download size={14} aria-hidden />
                  </button>
                )}
                <button type="button" aria-label={`删除 ${entry.title}`} title="删除" onClick={() => remove(entry)}>
                  <Trash2 size={14} aria-hidden />
                </button>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <div className="today-empty">
          <p className="text-base font-bold">还没有目标</p>
          <p className="mt-1 text-sm text-muted-foreground">告诉教练你想完成什么，1 分钟拆出今天就能开始的第一步。</p>
          <Link href="/?chat=new" className="mt-4 inline-flex h-10 items-center gap-1.5 rounded-xl bg-paddle px-5 text-sm font-bold text-white hover:bg-ink">
            <Plus size={16} aria-hidden /> 创建第一个目标
          </Link>
        </div>
      )}

      <div className="goals-hub-foot">
        <HistoryDetails label="做过的记录" />
        <div className="pt-2">
          <DataControls />
        </div>
      </div>
    </section>
  );
}
