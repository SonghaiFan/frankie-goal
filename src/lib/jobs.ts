"use client";

import { create } from "zustand";
import { fetchChapter, fetchFocusAction, fetchSplit } from "@/features/goals/day-client";
import type { PlanResponse } from "@/features/goals/types";
import { coachSay } from "./coach-feedback";
import { assembleDay, currentChapter, findPath, freshBudget, needsPlanning, nextLeaves, toSteps } from "./days";
import { FOCUS_DURATION_MS, setFocusSession } from "./focus-session";
import { localDate, type ScheduledTask } from "./goal-data";
import { getCopy } from "./i18n";
import { planningToday } from "./next-action";
import { useStore } from "./store";

interface JobState {
  active: Record<string, string>;
  failed: Record<string, string>;
}

export const useJobs = create<JobState>(() => ({ active: {}, failed: {} }));

const inFlight = new Map<string, Promise<unknown>>();

export const splitJobKey = (planId: string, stepId: string) => `split:${planId}:${stepId}`;
export const planJobKey = (planId: string, date: string) => `plan:${planId}:${date}`;
export const chapterJobKey = (planId: string) => `chapter:${planId}`;
export const focusJobKey = (taskId: string) => `focus:${taskId}`;

/** Deduplicate any async task by key and expose its live label to UI. */
export function runJob<T>(key: string, label: string, fn: () => Promise<T>): Promise<T> {
  const existing = inFlight.get(key);
  if (existing) return existing as Promise<T>;
  useJobs.setState((s) => {
    const failed = { ...s.failed };
    delete failed[key];
    return { active: { ...s.active, [key]: label }, failed };
  });
  const promise = fn().finally(() => {
    inFlight.delete(key);
    useJobs.setState((s) => {
      const active = { ...s.active };
      delete active[key];
      return { active };
    });
  });
  inFlight.set(key, promise);
  return promise;
}

/** Split one checkpoint into ≤1h pieces. Shared by AutoDay and manual clicks so they never collide. */
export function splitStepAsync(planId: string, stepId: string, opts: { date?: string; silent?: boolean } = {}): Promise<void> {
  const state = useStore.getState();
  const plan = state.plans.find((p) => p.id === planId);
  const where = plan && findPath(plan, stepId);
  const step = where?.path.at(-1);
  if (!plan || !where || !step || step.children?.length) return Promise.resolve();
  const key = splitJobKey(planId, stepId);
  const date = opts.date ?? localDate(new Date());
  return runJob(key, step.title, async () => {
    try {
      const drafts = await fetchSplit(plan, step, useStore.getState().language, useStore.getState().aiSettings?.apiKey);
      const fresh = useStore.getState().plans.find((p) => p.id === planId);
      const freshWhere = fresh && findPath(fresh, stepId);
      const freshStep = freshWhere?.path.at(-1);
      if (!fresh || !freshWhere || !freshStep || freshStep.children?.length) return;
      if (useStore.getState().tasks.some((t) => t.planId === planId && t.stepId === stepId && !t.done && !t.skipped)) return;
      useStore.getState().splitStep(planId, stepId, toSteps(drafts, date, freshWhere.phase.estimatedDays));
    } catch (error) {
      const c = getCopy(useStore.getState().language);
      const message = error instanceof Error ? error.message : c.jobs.splitFailed;
      useJobs.setState((s) => ({ failed: { ...s.failed, [key]: message } }));
      if (!opts.silent) coachSay(message);
      throw error;
    }
  });
}

/** Plan one goal's list for `date` (splitting >1h steps first via the shared split job). */
export function planDay(plan: PlanResponse, date: string, { extra = false }: { extra?: boolean } = {}): Promise<string | void> {
  const chapterId = currentChapter(plan)?.id;
  const key = planJobKey(plan.id, date);
  const c = getCopy(useStore.getState().language);
  return runJob(key, c.jobs.planningDay(date === localDate(new Date())), async () => {
    let note: string | void = undefined;
    const latest = () => useStore.getState().plans.find((p) => p.id === plan.id);
    for (let round = 0; round < 6; round++) {
      const p = latest();
      if (!p || currentChapter(p)?.id !== chapterId) return;
      const { tasks, language } = useStore.getState();
      const t = getCopy(language);
      const step = nextLeaves(p, tasks, extra ? 1 : freshBudget(p, tasks, date), { unsplitAsLeaf: Boolean(note) }).blocked;
      if (!step) break;
      useJobs.setState((s) => ({ active: { ...s.active, [key]: t.jobs.splittingStep(step.title) } }));
      try {
        await splitStepAsync(p.id, step.id, { date, silent: true });
      } catch (e) {
        note = (e as Error).message.includes("OPENROUTER")
          ? t.jobs.noAiFallback
          : t.jobs.splitFallback;
      }
    }
    const state = useStore.getState();
    const p = latest();
    if (!p || currentChapter(p)?.id !== chapterId) return note;
    if (extra) {
      if (date !== localDate(new Date()) || planningToday([p], state.tasks.filter((t) => t.planId === p.id), date)) return note;
      const { leaves } = nextLeaves(p, state.tasks, 1, { unsplitAsLeaf: true });
      if (leaves.length) state.addDay(p.id, date, assembleDay(p, state.tasks, date, leaves).filter((t) => t.kind === "session"));
    } else if (needsPlanning(p, state.tasks, date)) {
      const { leaves } = nextLeaves(p, state.tasks, freshBudget(p, state.tasks, date), { unsplitAsLeaf: true });
      state.addDay(p.id, date, assembleDay(p, state.tasks, date, leaves));
    }
    if (note) coachSay(note);
    return note;
  });
}

/** Generate checkpoints for a newly opened chapter or extend one after "not yet". */
export function detailChapterAsync(planId: string, phaseId: string, mode: "open" | "extend"): Promise<void> {
  const state = useStore.getState();
  const plan = state.plans.find((p) => p.id === planId);
  const phase = plan?.phases.find((p) => p.id === phaseId);
  if (!plan || !phase || (mode === "open" && phase.steps.length)) return Promise.resolve();
  const c = getCopy(state.language);
  return runJob(chapterJobKey(planId), mode === "open" ? c.jobs.openingChapter(phase.title) : c.jobs.extendingChapter, async () => {
    try {
      const drafts = await fetchChapter(plan, phase, mode, useStore.getState().tasks, useStore.getState().language, useStore.getState().aiSettings?.apiKey);
      const fresh = useStore.getState().plans.find((p) => p.id === planId);
      const freshPhase = fresh?.phases.find((p) => p.id === phaseId);
      if (!fresh || !freshPhase || (mode === "open" && freshPhase.steps.length)) return;
      useStore.getState().addCheckpoints(planId, phaseId, toSteps(drafts, localDate(new Date()), freshPhase.estimatedDays));
    } catch (e) {
      coachSay(getCopy(useStore.getState().language).jobs.chapterFailed((e as Error).message));
    }
  });
}

/** Fetch a 5-minute kickoff action for a task and start its focus session if still eligible. */
export function startFocusAsync(task: ScheduledTask, canStart: () => boolean = () => true): Promise<boolean> {
  const { plans, language } = useStore.getState();
  const c = getCopy(language);
  const plan = plans.find((p) => p.id === task.planId);
  const step = plan ? findPath(plan, task.stepId)?.path.at(-1) : undefined;
  const open = (action: string) => {
    if (!canStart()) return false;
    const today = localDate(new Date());
    const current = useStore.getState().tasks.find((t) => t.id === task.id);
    if (!current || current.done || current.skipped || current.startedAt || current.date !== today) return false;
    setFocusSession({ taskId: task.id, action, endsAt: Date.now() + FOCUS_DURATION_MS });
    return true;
  };
  if (step?.kickoff?.trim()) return Promise.resolve(open(step.kickoff));
  const title = task.title || step?.title || c.jobs.nextStepFallback;
  const description = task.description || step?.description || "";
  return runJob(focusJobKey(task.id), title, async () => {
    const action = await fetchFocusAction({ title, description, started: false, language }, useStore.getState().aiSettings?.apiKey)
      .catch(() => c.today.kickoffFallbackAction);
    return open(action);
  });
}
