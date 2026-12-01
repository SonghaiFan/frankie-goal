import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import type { PlanResponse, Language, PlanStep } from "@/features/goals/types";
import {
  localDate,
  parseBackup,
  BACKUP_VERSION,
  type ScheduledTask,
  type WorkspaceData,
} from "./goal-data";
import { carryOver, foldSubGoals, mapTree } from "./days";
import { pullNextAction } from "./next-action";

export interface Removed { plans: PlanResponse[]; tasks: ScheduledTask[] }

interface Store extends WorkspaceData {
  language: Language;
  lastSavedAt: Date | null;
  setLanguage: (language: Language) => void;
  importData: (value: unknown) => void;
  exportData: () => WorkspaceData & { version: number };
  addPlan: (plan: PlanResponse) => void;
  /** Removes the goal with all of its breakdowns and their schedule. Returns what was removed, for undo. */
  deletePlan: (id: string) => Removed;
  restore: (removed: Removed) => void;
  /** Confirm a day's list: append its new entries and mark the day planned. */
  addDay: (planId: string, date: string, entries: ScheduledTask[]) => void;
  pullNextTask: (today: string) => boolean;
  startTask: (id: string) => void;
  /** Check / uncheck; an item that completes its checkpoint clears (or reopens) that step. */
  toggleTask: (id: string) => void;
  unscheduleTask: (id: string) => void;
  discardTasks: (ids: string[]) => void;
  /** Keep old leftovers: they count as carried from today on. */
  renewTasks: (ids: string[], date: string) => void;
  skipTask: (id: string) => void;
  /** Send a goal from overview to the plan. */
  schedulePlan: (planId: string) => void;
  setStepDone: (planId: string, stepId: string, done: boolean) => void;
  /** Pass or skip the current chapter (or skip a locked one); the next locked chapter opens. Returns the opened chapter id. */
  closeChapter: (planId: string, phaseId: string, as: "done" | "skipped") => string | undefined;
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
      language: "zh",
      lastSavedAt: null,
      reconciledOn: null,
      setLanguage: (language) => set({ language }),
      addPlan: (plan) =>
        set((s) => ({
          plans: [plan, ...s.plans.filter((p) => p.id !== plan.id)],
          lastSavedAt: new Date(),
        })),
      deletePlan: (id) => {
        const { plans, tasks } = get();
        // A goal takes its breakdowns with it; otherwise they would resurface as orphan top-level goals.
        const doomed = new Set([id]);
        for (let grew = true; grew; ) {
          grew = false;
          for (const p of plans) if (p.parentId && doomed.has(p.parentId) && !doomed.has(p.id)) { doomed.add(p.id); grew = true; }
        }
        const removed = { plans: plans.filter((p) => doomed.has(p.id)), tasks: tasks.filter((t) => doomed.has(t.planId)) };
        set({ plans: plans.filter((p) => !doomed.has(p.id)), tasks: tasks.filter((t) => !doomed.has(t.planId)), lastSavedAt: new Date() });
        return removed;
      },
      restore: (removed) =>
        set((s) => ({
          plans: [...s.plans.filter((p) => !removed.plans.some((r) => r.id === p.id)), ...removed.plans],
          tasks: [...s.tasks.filter((t) => !removed.tasks.some((r) => r.id === t.id)), ...removed.tasks],
          lastSavedAt: new Date(),
        })),
      addDay: (planId, date, entries) =>
        set((s) => ({
          tasks: [...s.tasks, ...entries],
          plans: s.plans.map((p) => (p.id === planId && (p.plannedThrough ?? "") < date ? { ...p, plannedThrough: date } : p)),
          lastSavedAt: new Date(),
        })),
      pullNextTask: (today) => {
        const { plans, tasks } = get();
        const updated = pullNextAction(plans, tasks, today);
        if (!updated) return false;
        set({ tasks: updated, lastSavedAt: new Date() });
        return true;
      },
      startTask: (id) => set((s) => ({ tasks: s.tasks.map((t) => t.id === id && !t.done ? { ...t, startedAt: new Date().toISOString() } : t), lastSavedAt: new Date() })),
      toggleTask: (id) => {
        const task = get().tasks.find((t) => t.id === id);
        if (!task) return;
        const done = !task.done;
        set((s) => ({ tasks: s.tasks.map((t) => (t.id === id ? { ...t, done } : t)), lastSavedAt: new Date() }));
        if (task.completesStep) get().setStepDone(task.planId, task.stepId, done);
      },
      unscheduleTask: (id) => set((s) => ({ tasks: s.tasks.filter((t) => t.id !== id), lastSavedAt: new Date() })),
      discardTasks: (ids) => set((s) => ({ tasks: s.tasks.filter((t) => !ids.includes(t.id)), lastSavedAt: new Date() })),
      renewTasks: (ids, date) => set((s) => ({ tasks: s.tasks.map((t) => (ids.includes(t.id) ? { ...t, carriedFrom: date } : t)), lastSavedAt: new Date() })),
      skipTask: (id) =>
        set((s) => ({ tasks: s.tasks.map((t) => (t.id === id && t.kind === "occurrence" && !t.done ? { ...t, skipped: true } : t)), lastSavedAt: new Date() })),
      schedulePlan: (planId) =>
        set((s) => ({
          plans: s.plans.map((p) => (p.id === planId && !p.scheduledOn ? { ...p, scheduledOn: localDate(new Date()) } : p)),
          lastSavedAt: new Date(),
        })),
      setStepDone: (planId, stepId, done) =>
        set((s) => ({
          plans: mapStep(s.plans, planId, stepId, (step) => {
            const next = { ...step };
            if (done) next.doneOn = step.doneOn ?? localDate(new Date());
            else delete next.doneOn;
            return next;
          }),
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
      splitStep: (planId, stepId, children) =>
        set((s) => ({
          plans: mapStep(s.plans, planId, stepId, (step) => ({ ...step, children })),
          // An unchecked item for the whole step gives way to its pieces.
          tasks: s.tasks.filter((t) => !(t.planId === planId && t.stepId === stepId && !t.done && !t.startedAt)),
          lastSavedAt: new Date(),
        })),
      addCheckpoints: (planId, phaseId, steps) =>
        set((s) => ({
          plans: s.plans.map((p) => p.id !== planId ? p : {
            ...p, phases: p.phases.map((ph) => (ph.id === phaseId ? { ...ph, steps: [...ph.steps, ...steps] } : ph)),
          }),
          lastSavedAt: new Date(),
        })),
      reconcileToday: (force) => {
        const state = get();
        const today = localDate(new Date());
        // Sub-goals from the old "往下拆" become children of their step, on every load (no-op once done).
        const folded = foldSubGoals(state.plans, state.tasks);
        if (folded.changed) set({ plans: folded.plans, tasks: folded.tasks, lastSavedAt: new Date() });
        if (!force && state.reconciledOn === today) return;
        const r = carryOver(get().tasks, today);
        set({ tasks: r.tasks, reconciledOn: today, ...(r.carried.length + r.skipped.length ? { lastSavedAt: new Date() } : {}) });
      },
      importData: (value) => set({ ...parseBackup(value), reconciledOn: null, lastSavedAt: new Date() }),
      exportData: () => {
        const { plans, tasks } = get();
        return { version: BACKUP_VERSION, plans, tasks };
      },
    }),
    {
      name: "frankie-goal-v1",
      version: 1,
      storage: createJSONStorage(() => window.localStorage),
      partialize: ({ plans, tasks, language, lastSavedAt, reconciledOn }) => ({
        plans,
        tasks,
        language,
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
