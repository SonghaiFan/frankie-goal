import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import type { PlanResponse, Language, PlanStep } from "@/features/goals/types";
import type { CoachThread } from "@/features/goals/intake";
import {
  addConversation,
  localDate,
  type ScheduledTask,
  type WorkspaceData,
} from "./goal-data";
import { carryOver, checkpointCompletion, findPath, mapTree } from "./days";
import { rescheduleTask, undoRescheduleTask, type RescheduleReceipt } from "./plan-actions";
import { useFocusSession } from "./focus-session";
import { DEFAULT_AI_SETTINGS, type AiSettings } from "./ai-settings";

type Removed = WorkspaceData;

interface Store extends WorkspaceData {
  language: Language;
  lastSavedAt: Date | null;
  aiSettings: AiSettings;
  setLanguage: (language: Language) => void;
  setAiSettings: (patch: Partial<AiSettings>) => void;
  importConversation: (value: unknown) => boolean;
  openingThreadId?: string;
  /** Active conversation target when chatting from Today / Goals overview. */
  chatFocus?: { kind: "plan" | "thread"; id: string };
  addPlan: (plan: PlanResponse, threadId?: string) => void;
  saveCoachThread: (thread: CoachThread, context?: string) => void;
  applyCoachProposal: (threadId: string, proposalId: string) => RescheduleReceipt | undefined;
  dismissCoachProposal: (threadId: string, proposalId: string) => void;
  undoReschedule: (receipt: RescheduleReceipt) => boolean;
  coachPending: Record<string, string>;
  /** Removes the goal with all of its breakdowns and their schedule. Returns what was removed, for undo. */
  deletePlan: (id: string) => Removed;
  deleteThread: (id: string) => CoachThread | undefined;
  restore: (removed: Removed) => void;
  /** Confirm a day's list: append its new entries and mark the day planned. */
  addDay: (planId: string, date: string, entries: ScheduledTask[]) => void;
  startTask: (id: string) => void;
  /** Check / uncheck; an item that completes its checkpoint clears (or reopens) that step. */
  setTaskDone: (id: string, done: boolean) => void;
  unscheduleTask: (id: string) => ScheduledTask | undefined;
  restoreTask: (task: ScheduledTask) => void;
  discardTasks: (ids: string[]) => void;
  /** Keep old leftovers: they count as carried from today on. */
  renewTasks: (ids: string[], date: string) => void;
  setTaskSkipped: (id: string, skipped: boolean) => void;
  /** Send a goal from overview to the plan. */
  schedulePlan: (planId: string) => void;
  /** Pass or skip the current chapter (or skip a locked one); the next locked chapter opens. Returns the opened chapter id. */
  closeChapter: (planId: string, phaseId: string, as: "done" | "skipped") => string | undefined;
  /** Reopen a skipped or completed chapter as current (or locked if another is already current). */
  reopenChapter: (planId: string, phaseId: string) => void;
  /** Reset a goal's chapters, step completions, and scheduled tasks back to Chapter 1. */
  resetPlan: (planId: string) => void;
  /** Fill a chapter that just opened, or add checkpoints after "not yet". */
  addCheckpoints: (planId: string, phaseId: string, steps: PlanStep[]) => void;
  /** Put the pieces a step was split into under it. */
  splitStep: (planId: string, stepId: string, children: PlanStep[]) => void;
  /** Once a day: leftovers move to today, missed repeat runs are skipped. */
  reconcileToday: (force?: boolean) => void;
  reconciledOn: string | null;
}
function mapStep(plans: PlanResponse[], planId: string, stepId: string, fn: (s: PlanStep) => PlanStep) {
  return plans.map((p) => (p.id !== planId ? p : mapTree(p, stepId, fn)));
}
export const useStore = create<Store>()(
  persist(
    (set, get) => ({
      plans: [],
      tasks: [],
      coachThreads: [],
      coachPending: {},
      language: "zh",
      aiSettings: DEFAULT_AI_SETTINGS,
      lastSavedAt: null,
      reconciledOn: null,
      setLanguage: (language) => set({ language }),
      setAiSettings: (patch) =>
        set((s) => {
          const prev = s.aiSettings ?? DEFAULT_AI_SETTINGS;
          const switchingBackend = patch.backend !== undefined && patch.backend !== prev.backend;
          return {
            aiSettings: {
              ...prev,
              ...patch,
              model: patch.model !== undefined ? patch.model : switchingBackend ? "" : prev.model,
            },
          };
        }),
      addPlan: (plan, threadId) =>
        set((s) => ({
          plans: [plan, ...s.plans.filter((p) => p.id !== plan.id)],
          coachThreads: threadId ? s.coachThreads.map((thread) =>
            thread.id === threadId ? { ...thread, planId: plan.id, brief: undefined } : thread) : s.coachThreads,
          lastSavedAt: new Date(),
        })),
      saveCoachThread: (thread, context) => set((s) => ({
        coachThreads: [thread, ...s.coachThreads.filter((item) => item.id !== thread.id)],
        plans: context === undefined ? s.plans : s.plans.map((plan) =>
          plan.id === thread.planId ? { ...plan, context } : plan),
        lastSavedAt: new Date(),
      })),
      applyCoachProposal: (threadId, proposalId) => {
        let receipt: RescheduleReceipt | undefined;
        set((s) => {
          const thread = s.coachThreads.find((item) => item.id === threadId);
          const proposal = thread?.proposal;
          if (!proposal || proposal.id !== proposalId || proposal.planId !== thread.planId || s.coachPending[threadId] ||
              useFocusSession.getState().session?.taskId === proposal.taskId) return s;
          const plan = s.plans.find((item) => item.id === proposal.planId);
          receipt = plan && rescheduleTask(plan, s.tasks, proposal, localDate(new Date()));
          if (!receipt) return s;
          const { before, after } = receipt;
          return {
            tasks: s.tasks.map((task) => task === before ? after : task),
            coachThreads: s.coachThreads.map((item) => item === thread ? { ...item, proposal: undefined } : item),
            lastSavedAt: new Date(),
          };
        });
        return receipt;
      },
      dismissCoachProposal: (threadId, proposalId) => set((s) => ({
        coachThreads: s.coachThreads.map((item) => item.id === threadId && item.proposal?.id === proposalId
          ? { ...item, proposal: undefined } : item),
      })),
      undoReschedule: (receipt) => {
        let undone = false;
        set((s) => {
          const plan = s.plans.find((item) => item.id === receipt.after.planId);
          if (!plan || useFocusSession.getState().session?.taskId === receipt.after.id) return s;
          const previous = undoRescheduleTask(plan, s.tasks, receipt, localDate(new Date()));
          if (!previous) return s;
          undone = true;
          return { tasks: s.tasks.map((task) => task.id === previous.id ? previous : task), lastSavedAt: new Date() };
        });
        return undone;
      },
      deletePlan: (id) => {
        const { plans, tasks, coachThreads, coachPending } = get();
        const linked = (thread: CoachThread) => thread.planId === id;
        const removed = {
          plans: plans.filter((p) => p.id === id),
          tasks: tasks.filter((t) => t.planId === id),
          coachThreads: coachThreads.filter(linked),
        };
        const pending = { ...coachPending };
        for (const thread of removed.coachThreads) delete pending[thread.id];
        set({ plans: plans.filter((p) => p.id !== id), tasks: tasks.filter((t) => t.planId !== id),
          coachThreads: coachThreads.filter((thread) => !linked(thread)), coachPending: pending, lastSavedAt: new Date() });
        return removed;
      },
      deleteThread: (id) => {
        const { coachThreads, coachPending } = get();
        const removed = coachThreads.find((t) => t.id === id);
        if (!removed) return;
        const pending = { ...coachPending };
        delete pending[id];
        set({ coachThreads: coachThreads.filter((t) => t.id !== id), coachPending: pending, lastSavedAt: new Date() });
        return removed;
      },
      restore: (removed) =>
        set((s) => ({
          plans: [...s.plans.filter((p) => !removed.plans.some((r) => r.id === p.id)), ...removed.plans],
          tasks: [...s.tasks.filter((t) => !removed.tasks.some((r) => r.id === t.id)), ...removed.tasks],
          coachThreads: [...s.coachThreads.filter((t) => !removed.coachThreads.some((r) => r.id === t.id)), ...removed.coachThreads],
          lastSavedAt: new Date(),
        })),
      addDay: (planId, date, entries) =>
        set((s) => ({
          tasks: [...s.tasks, ...entries],
          plans: s.plans.map((p) => (p.id === planId && (p.plannedThrough ?? "") < date ? { ...p, plannedThrough: date } : p)),
          lastSavedAt: new Date(),
        })),
      startTask: (id) => set((s) => {
        const task = s.tasks.find(t => t.id === id);
        if (!task || task.done || task.skipped || task.startedAt) return s;
        return { tasks: s.tasks.map(t => t === task ? { ...t, startedAt: new Date().toISOString() } : t), lastSavedAt: new Date() };
      }),
      setTaskDone: (id, done) => set(s => {
        const task = s.tasks.find(t => t.id === id);
        if (!task || task.skipped || task.done === done) return s;
        const tasks = s.tasks.map(t => t === task ? { ...t, done } : t);
        const progress = task.completesStep
          ? checkpointCompletion(s.plans, tasks, task.planId, task.stepId, done, localDate(new Date()))
          : { tasks };
        return { ...progress, lastSavedAt: new Date() };
      }),
      unscheduleTask: (id) => {
        const { tasks } = get();
        const task = tasks.find(t => t.id === id && !t.done && !t.skipped && !t.seriesId);
        if (!task) return;
        set({ tasks: tasks.filter(t => t.id !== id), lastSavedAt: new Date() });
        return task;
      },
      restoreTask: (task) => set((s) => {
        const plan = s.plans.find(p => p.id === task.planId);
        if (!plan || !findPath(plan, task.stepId) || s.tasks.some(t =>
          t.id === task.id || (t.planId === task.planId && t.stepId === task.stepId && t.date === task.date)
        )) return s;
        return { tasks: [...s.tasks, task], lastSavedAt: new Date() };
      }),
      discardTasks: (ids) => set((s) => ({ tasks: s.tasks.filter((t) => !ids.includes(t.id)), lastSavedAt: new Date() })),
      renewTasks: (ids, date) => set((s) => ({ tasks: s.tasks.map((t) => (ids.includes(t.id) ? { ...t, carriedFrom: date } : t)), lastSavedAt: new Date() })),
      setTaskSkipped: (id, skipped) => set((s) => {
        const task = s.tasks.find(t => t.id === id && t.kind === "occurrence" && !t.done);
        if (!task || Boolean(task.skipped) === skipped) return s;
        return { tasks: s.tasks.map(t => t === task ? { ...t, skipped } : t), lastSavedAt: new Date() };
      }),
      schedulePlan: (planId) =>
        set((s) => ({
          plans: s.plans.map((p) => (p.id === planId && !p.scheduledOn ? { ...p, scheduledOn: localDate(new Date()) } : p)),
          lastSavedAt: new Date(),
        })),
      closeChapter: (planId, phaseId, as) => {
        const plan = get().plans.find((p) => p.id === planId);
        const i = plan?.phases.findIndex((p) => p.id === phaseId) ?? -1;
        if (!plan || i < 0) throw new Error("找不到章节");
        const today = localDate(new Date());
        const wasCurrent = plan.phases[i].status === "current";
        const next = wasCurrent ? plan.phases.slice(i + 1).find((p) => p.status === "locked") : undefined;
        set((s) => ({
          plans: s.plans.map((p) => p.id !== planId ? p : {
            ...p,
            phases: p.phases.map((ph) =>
              ph.id === phaseId ? { ...ph, status: as, doneOn: today } :
              ph.id === next?.id ? { ...ph, status: "current", startedOn: today } : ph),
          }),
          lastSavedAt: new Date(),
        }));
        return next?.id;
      },
      reopenChapter: (planId, phaseId) => {
        const today = localDate(new Date());
        set((s) => ({
          plans: s.plans.map((p) => {
            if (p.id !== planId) return p;
            const hasCurrent = p.phases.some((ph) => ph.status === "current");
            return {
              ...p,
              plannedThrough: undefined,
              phases: p.phases.map((ph) => {
                if (ph.id !== phaseId) return ph;
                const reopened = { ...ph, status: (hasCurrent ? "locked" : "current") as "locked" | "current" };
                delete reopened.doneOn;
                if (!hasCurrent) reopened.startedOn = today;
                return reopened;
              }),
            };
          }),
          lastSavedAt: new Date(),
        }));
      },
      resetPlan: (planId) => {
        const today = localDate(new Date());
        const clearSteps = (steps: PlanStep[]): PlanStep[] =>
          steps.map((step) => {
            const next = { ...step };
            delete next.doneOn;
            if (next.children) next.children = clearSteps(next.children);
            return next;
          });
        set((s) => ({
          plans: s.plans.map((p) => {
            if (p.id !== planId) return p;
            return {
              ...p,
              plannedThrough: undefined,
              phases: p.phases.map((ph, index) => {
                const next = {
                  ...ph,
                  status: (index === 0 ? "current" : "locked") as "current" | "locked",
                  steps: clearSteps(ph.steps),
                };
                delete next.doneOn;
                if (index === 0) next.startedOn = today;
                else delete next.startedOn;
                return next;
              }),
            };
          }),
          tasks: s.tasks.filter((t) => t.planId !== planId),
          lastSavedAt: new Date(),
        }));
      },
      splitStep: (planId, stepId, children) =>
        set((s) => {
          const plan = s.plans.find((p) => p.id === planId);
          const step = plan && findPath(plan, stepId)?.path.at(-1);
          if (!step || step.children?.length || !children.length) return s;
          return {
            plans: mapStep(s.plans, planId, stepId, (curr) => ({ ...curr, children })),
            // An unchecked item for the whole step gives way to its pieces.
            tasks: s.tasks.filter((t) => !(t.planId === planId && t.stepId === stepId && !t.done && !t.skipped && !t.startedAt)),
            lastSavedAt: new Date(),
          };
        }),
      addCheckpoints: (planId, phaseId, steps) =>
        set((s) => {
          if (!steps.length || !s.plans.some((p) => p.id === planId && p.phases.some((ph) => ph.id === phaseId))) return s;
          return {
            plans: s.plans.map((p) => p.id !== planId ? p : {
              ...p, phases: p.phases.map((ph) => (ph.id === phaseId ? { ...ph, steps: [...ph.steps, ...steps] } : ph)),
            }),
            lastSavedAt: new Date(),
          };
        }),
      reconcileToday: (force) => {
        const state = get();
        const today = localDate(new Date());
        if (!force && state.reconciledOn === today) return;
        const r = carryOver(state.tasks, today);
        set({ tasks: r.tasks, reconciledOn: today, ...(r.carried.length + r.skipped.length ? { lastSavedAt: new Date() } : {}) });
      },
      importConversation: (value) => {
        const data = addConversation(get(), value);
        if (!data) return false;
        set({ ...data, reconciledOn: null, lastSavedAt: new Date() });
        return true;
      },
    }),
    {
      name: "frankie-goal-v1",
      version: 1,
      storage: createJSONStorage(() => window.localStorage),
      partialize: ({ plans, tasks, coachThreads, openingThreadId, language, aiSettings, lastSavedAt, reconciledOn }) => ({
        plans,
        tasks,
        coachThreads,
        openingThreadId,
        language,
        aiSettings,
        lastSavedAt,
        reconciledOn,
      }),
      onRehydrateStorage: () => (state) => {
        if (!state) return;
        if (state.lastSavedAt) state.lastSavedAt = new Date(state.lastSavedAt);
      },
    },
  ),
);
// Another tab saved: reload from storage so this tab never writes back a stale copy.
if (typeof window !== "undefined") {
  window.addEventListener("storage", (e) => {
    if (e.key === "frankie-goal-v1") void useStore.persist.rehydrate();
  });
}
