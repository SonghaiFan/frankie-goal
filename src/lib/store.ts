import { resolveDecomposition } from "./decomposition";
import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import type { PlanResponse, Language } from "@/features/goals/types";
import type { TimeBlockContent } from "@/types/time";
import {
  normalizePlanner,
  parseBackup,
  parseLocalDate,
  validateRange,
  type PlannerData,
  type WorkspaceData,
} from "./goal-data";
import { validateDailyDraft, type DailyDraft } from "./daily-plan";
import type { PlanStep, Recurrence, WorkKind } from "@/features/goals/types";
import { localDate } from "./goal-data";
import {
  findStep,
  moveTask as moveTaskPure,
  reconcile,
  seriesKey,
  seriesOccurrences,
  type Conflict,
  type Move,
} from "./scheduler";

export interface Removed { plans: PlanResponse[]; tasks: import("./goal-data").ScheduledTask[] }

export interface SlipReport {
  date: string;
  moves: Move[];
  skipped: number;
  madeUp: number;
  /** For a targeted undo that leaves later edits alone. */
  skippedIds: string[];
  madeUpIds: string[];
  conflicts: Conflict[];
}
import { toast } from "sonner";

interface Store extends WorkspaceData {
  language: Language;
  lastSavedAt: Date | null;
  isSaving: boolean;
  setLanguage: (language: Language) => void;
  setData: (data: PlannerData) => void;
  updateBlockMetadata: (id: string, content: TimeBlockContent) => void;
  resetData: () => void;
  importData: (value: unknown) => void;
  exportData: () => WorkspaceData & { version: 1 };
  saveChanges: () => Promise<void>;
  addPlan: (plan: PlanResponse) => void;
  /** Removes the goal with all of its breakdowns and their schedule. Returns what was removed, for undo. */
  deletePlan: (id: string) => Removed;
  restore: (removed: Removed) => void;
  scheduleTask: (planId: string, stepId: string, date: string) => void;
  applyDailyPlan: (planId: string, draft: DailyDraft) => void;
  startTask: (id: string) => void;
  toggleTask: (id: string) => void;
  unscheduleTask: (id: string) => void;
  /** Set how a leaf reaches the calendar, and rebuild its calendar entries deterministically. */
  setStepKind: (planId: string, stepId: string, change: { kind: WorkKind; recurrence?: Recurrence; milestoneDate?: string }) => void;
  /** Daily pass: expire missed habit runs (make-ups at the end), slip overdue sessions, ripple. Once per day. */
  reconcileToday: (force?: boolean) => void;
  undoSlip: () => void;
  dismissSlip: () => void;
  /** User drag / date pick on a scheduled entry: pin it and carry dependents. */
  moveTask: (id: string, date: string) => void;
  skipTask: (id: string) => void;
  reconciledOn: string | null;
  slip: SlipReport | null;
}
const now = new Date();
now.setHours(0, 0, 0, 0);
const end = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59);
const emptyMetadata: Record<string, TimeBlockContent> = {};
export const useStore = create<Store>()(
  persist(
    (set, get) => ({
      data: { dateRange: { from: now, to: end }, metadata: {} },
      plans: [],
      tasks: [],
      language: "zh",
      lastSavedAt: null,
      isSaving: false,
      reconciledOn: null,
      slip: null,
      setLanguage: (language) => set({ language }),
      setData: (data) => {
        validateRange(data.dateRange);
        set({ data, lastSavedAt: new Date() });
      },
      updateBlockMetadata: (id, content) =>
        set((s) => ({
          data: s.data
            ? { ...s.data, metadata: { ...s.data.metadata, [id]: content } }
            : null,
          lastSavedAt: new Date(),
        })),
      resetData: () => set({ data: null, tasks: [], lastSavedAt: new Date() }),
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
      scheduleTask: (planId, stepId, date) => {
        const state = get(),
          day = parseLocalDate(date);
        if (
          !state.plans.some(
            (p) =>
              p.id === planId &&
              p.phases.some((ph) => ph.steps.some((s) => s.id === stepId)),
          )
        )
          throw new Error("找不到任务");
        const current = state.data?.dateRange;
        const dateRange = {
          from: current && current.from < day ? current.from : day,
          to: current && current.to > day ? current.to : day,
        };
        validateRange(dateRange);
        if (
          state.tasks.some(
            (t) => t.planId === planId && t.stepId === stepId && t.batchId,
          )
        )
          throw new Error("该步骤已拆成每日行动，请使用每日计划重新规划日期");
        const existing = state.tasks.find(
          (t) => t.planId === planId && t.stepId === stepId,
        );
        set({
          data: { dateRange, metadata: state.data?.metadata || {} },
          tasks: [
            ...state.tasks.filter((t) => t !== existing),
            {
              id: existing?.id || crypto.randomUUID(),
              planId,
              stepId,
              date,
              done: existing?.done || false,
              kind: "session" as const,
            },
          ],
          lastSavedAt: new Date(),
        });
      },
      applyDailyPlan: (planId, draft) => {
        const state = get(),
          plan = state.plans.find((p) => p.id === planId);
        if (!plan) throw new Error("找不到目标");
        if (!draft.actions.length) throw new Error("本期没有可执行行动，请调整日期或可用时间后重新生成");
        validateDailyDraft(plan, draft, state.tasks, state.plans);
        const batchId = crypto.randomUUID();
        const actionIds = new Map(draft.actions.map((a) => [a.actionId, crypto.randomUUID()]));
        const sources = resolveDecomposition(plan, state.plans).sources;
        const tasks = [
          // Keep history, habit runs and milestones; replace only this goal's unfinished sessions.
          ...state.tasks.filter((t) => t.planId !== planId || t.done || t.seriesId || t.kind === "milestone"),
          ...draft.actions.map((a) => ({
            id: (a.actionId ? actionIds.get(a.actionId) : undefined) || crypto.randomUUID(),
            planId,
            stepId: a.stepId,
            date: a.date,
            done: false,
            title: a.title,
            description: a.description,
            minutes: a.minutes,
            batchId,
            kind: "session" as const,
            ...(a.sourceKey ? {
              sourceKey: a.sourceKey,
              sourcePath: sources.find((s) => s.key === a.sourceKey)?.path,
              acceptance: a.acceptance,
              dependsOn: a.dependsOn?.map((id) => actionIds.get(id)!),
            } : {}),
          })),
        ];
        const current = state.data?.dateRange,
          from = parseLocalDate(draft.settings.startDate),
          to = parseLocalDate(draft.settings.endDate);
        const dateRange = {
          from: current && current.from < from ? current.from : from,
          to: current && current.to > to ? current.to : to,
        };
        validateRange(dateRange);
        set({
          tasks,
          plans: state.plans.map((p) =>
            p.id === planId ? { ...p, planning: draft.settings, horizon: draft.horizon } : p,
          ),
          data: { dateRange, metadata: state.data?.metadata || {} },
          lastSavedAt: new Date(),
        });
      },
      startTask: (id) => set((s) => ({ tasks: s.tasks.map((t) => t.id === id && !t.done ? { ...t, startedAt: new Date().toISOString() } : t), lastSavedAt: new Date() })),
      toggleTask: (id) =>
        set((s) => ({
          tasks: s.tasks.map((t) =>
            t.id === id ? { ...t, done: !t.done } : t,
          ),
          lastSavedAt: new Date(),
        })),
      setStepKind: (planId, stepId, change) => {
        const state = get();
        const found = findStep(state.plans, planId, stepId);
        if (!found) throw new Error("找不到行动");
        const step: PlanStep = { ...found.step, kind: change.kind };
        delete step.recurrence;
        delete step.milestoneDate;
        if (change.kind === "habit") {
          if (!change.recurrence) throw new Error("请先设置习惯频率");
          step.recurrence = change.recurrence;
        }
        if (change.kind === "milestone") {
          if (!change.milestoneDate) throw new Error("请选择节点日期");
          parseLocalDate(change.milestoneDate);
          step.milestoneDate = change.milestoneDate;
        }
        const plans = state.plans.map((p) => p.id !== planId ? p : {
          ...p, phases: p.phases.map((ph) => ({ ...ph, steps: ph.steps.map((s) => (s.id === stepId ? step : s)) })),
        });
        const plan = plans.find((p) => p.id === planId)!;
        const series = seriesKey(planId, stepId);
        const mine = (t: (typeof state.tasks)[number]) => t.planId === planId && t.stepId === stepId;
        // Drop this step's unfinished entries of other kinds; history (done / skipped / started) stays.
        let tasks = state.tasks.filter((t) => !mine(t) || t.done || t.skipped || (t.startedAt && t.kind !== "occurrence"));
        if (change.kind === "habit") {
          const others = tasks.filter((t) => !mine(t));
          const occupied: Record<string, number> = {};
          for (const t of others) if (!t.skipped) occupied[t.date] = (occupied[t.date] ?? 0) + (t.minutes ?? 30);
          const runs = seriesOccurrences(plan, step, step.recurrence!, tasks, localDate(new Date()), {
            allowed: plan.planning?.weekdays, occupied, dailyMinutes: plan.planning?.dailyMinutes,
          });
          tasks = [...others, ...tasks.filter((t) => mine(t) && t.seriesId !== series), ...runs];
        } else if (change.kind === "milestone") {
          tasks = [...tasks.filter((t) => !(mine(t) && t.kind === "milestone" && !t.done)), {
            id: crypto.randomUUID(), planId, stepId, date: step.milestoneDate!, done: false, kind: "milestone", pinned: true, title: step.title, minutes: 0,
          }];
        }
        const dates = tasks.map((t) => t.date).sort();
        const current = state.data?.dateRange;
        let data = state.data;
        if (dates.length) {
          const from = parseLocalDate(dates[0]), to = parseLocalDate(dates.at(-1)!);
          const dateRange = { from: current && current.from < from ? current.from : from, to: current && current.to > to ? current.to : to };
          try { validateRange(dateRange); data = { dateRange, metadata: state.data?.metadata || {} }; } catch { /* keep range */ }
        }
        set({ plans, tasks, data, lastSavedAt: new Date() });
      },
      reconcileToday: (force) => {
        const state = get();
        const today = localDate(new Date());
        if (!force && state.reconciledOn === today) return;
        const r = reconcile(state.tasks, state.plans, today);
        const changed = r.moves.length + r.skipped.length + r.madeUp.length > 0;
        set({
          tasks: r.tasks,
          reconciledOn: today,
          slip: changed || r.conflicts.length
            ? { date: today, moves: r.moves, skipped: r.skipped.length, madeUp: r.madeUp.length, skippedIds: r.skipped, madeUpIds: r.madeUp, conflicts: r.conflicts }
            : null,
          ...(changed ? { lastSavedAt: new Date() } : {}),
        });
      },
      undoSlip: () => {
        const { slip } = get();
        if (!slip || slip.date !== localDate(new Date())) return;
        // Revert only what the reconcile did; anything edited since stays.
        const from = new Map(slip.moves.map((m) => [m.id, m.from]));
        const skipped = new Set(slip.skippedIds), madeUp = new Set(slip.madeUpIds);
        set((s) => ({
          tasks: s.tasks
            .filter((t) => !madeUp.has(t.id) || t.done)
            .map((t) => {
              let next = t;
              if (from.has(t.id) && !t.done) next = { ...next, date: from.get(t.id)!, originalDate: next.originalDate === from.get(t.id) ? undefined : next.originalDate };
              if (skipped.has(t.id)) next = { ...next, skipped: undefined };
              return next;
            }),
          slip: null,
          lastSavedAt: new Date(),
        }));
      },
      dismissSlip: () => set({ slip: null }),
      moveTask: (id, date) => {
        const state = get();
        const r = moveTaskPure(state.tasks, state.plans, id, date, localDate(new Date()));
        set({ tasks: r.tasks, lastSavedAt: new Date(),
          slip: r.conflicts.length ? { date: localDate(new Date()), moves: [], skipped: 0, madeUp: 0, skippedIds: [], madeUpIds: [], conflicts: r.conflicts } : state.slip });
      },
      skipTask: (id) => {
        set((s) => ({ tasks: s.tasks.map((t) => (t.id === id && t.kind === "occurrence" && !t.done ? { ...t, skipped: true } : t)) }));
        // Top the series back up so the habit is still done in full.
        const state = get();
        const r = reconcile(state.tasks, state.plans, localDate(new Date()));
        set({ tasks: r.tasks, lastSavedAt: new Date() });
      },
      unscheduleTask: (id) =>
        set((s) => ({
          tasks: s.tasks.filter((t) => t.id !== id),
          lastSavedAt: new Date(),
        })),
      importData: (value) => {
        const imported = parseBackup(value),
          state = get();
        if (imported.kind === "workspace")
          set({ ...imported.value, lastSavedAt: new Date() });
        else if (imported.kind === "planner")
          set({ data: imported.value.data, lastSavedAt: new Date() });
        else {
          // Preserve existing plans and schedules if an imported ID conflicts.
          const plans = imported.value.plans.map((p) => ({ ...p }));
          const ids = new Map(
            plans.map((p) => [
              p.id,
              state.plans.some((old) => old.id === p.id)
                ? crypto.randomUUID()
                : p.id,
            ]),
          );
          for (const p of plans) {
            p.id = ids.get(p.id)!;
            if (p.parentId) p.parentId = ids.get(p.parentId) || p.parentId;
          }
          set({ plans: [...plans, ...state.plans], lastSavedAt: new Date() });
        }
      },
      exportData: () => {
        const { data, plans, tasks } = get();
        return { version: 1, data, plans, tasks };
      },
      saveChanges: async () => {
        set({ lastSavedAt: new Date() });
        toast.success("已保存到此浏览器");
      },
    }),
    {
      name: "frankie-goal-v1",
      version: 1,
      storage: createJSONStorage(() => window.localStorage),
      partialize: ({ data, plans, tasks, language, lastSavedAt, reconciledOn }) => ({
        data,
        plans,
        tasks,
        language,
        lastSavedAt,
        reconciledOn,
      }),
      onRehydrateStorage: () => (state) => {
        if (!state) return;
        if (state.data) state.data = normalizePlanner(state.data);
        if (state.lastSavedAt) state.lastSavedAt = new Date(state.lastSavedAt);
      },
    },
  ),
);
export const useData = () => useStore((s) => s.data);
export const useDateRange = () => useStore((s) => s.data?.dateRange ?? null);
export const useMetadata = () =>
  useStore((s) => s.data?.metadata ?? emptyMetadata);
export const useIsSaving = () => useStore((s) => s.isSaving);
export const useLastSavedAt = () => useStore((s) => s.lastSavedAt);
export const useHasCachedData = () => useStore((s) => Boolean(s.data));
export const useStoreActions = () => ({
  setData: useStore((s) => s.setData),
  updateBlockMetadata: useStore((s) => s.updateBlockMetadata),
  resetData: useStore((s) => s.resetData),
  importData: useStore((s) => s.importData),
  exportData: useStore((s) => s.exportData),
  saveChanges: useStore((s) => s.saveChanges),
});

// Another tab saved: reload from storage so this tab never writes back a stale copy.
if (typeof window !== "undefined") {
  window.addEventListener("storage", (e) => {
    if (e.key === "frankie-goal-v1") void useStore.persist.rehydrate();
  });
}
