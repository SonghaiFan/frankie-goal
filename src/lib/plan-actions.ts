import { isCalendarDate, type CoachProgress, type TaskReschedule } from "../features/goals/intake.ts";
import type { PlanResponse } from "../features/goals/types.ts";
import { checkpoints, findPath, isCleared, isHabit } from "./days.ts";
import type { ScheduledTask } from "./goal-data.ts";

function movable(plan: PlanResponse, task: ScheduledTask, today: string) {
  if (task.planId !== plan.id || task.done || task.skipped || task.startedAt ||
      task.seriesId || task.occurrence || task.kind === "occurrence" || task.date < today) return false;
  const location = findPath(plan, task.stepId);
  return Boolean(location && location.phase.status === "current" &&
    !location.path.some(isCleared) && !isHabit(location.path.at(-1)!));
}

export function coachProgress(plan: PlanResponse, tasks: ScheduledTask[], today: string, focusId?: string, kickoffId?: string): CoachProgress {
  const items = tasks.filter((task) => task.planId === plan.id);
  const steps = plan.phases.flatMap(checkpoints);
  return {
    today,
    chapterDone: plan.phases.filter((phase) => phase.status === "done").length,
    chaptersTotal: plan.phases.length,
    checkpointsDone: steps.filter(isCleared).length,
    checkpointsTotal: steps.length,
    tasksDone: items.filter((task) => task.done).length,
    tasksTotal: items.length,
    items: items.filter((task) => task.id.length > 0 && task.id.length <= 200 && isCalendarDate(task.date)).sort((a, b) =>
      Number(b.id === focusId) - Number(a.id === focusId)
      || Number(a.done || a.skipped) - Number(b.done || b.skipped)
      || a.date.localeCompare(b.date),
    ).slice(0, 24).map((task) => ({
      id: task.id,
      title: (task.title || findPath(plan, task.stepId)?.path.at(-1)?.title || "未命名任务").slice(0, 500),
      date: task.date,
      status: task.done ? "done" : task.skipped ? "skipped" : task.startedAt ? "started" : "todo",
      canMove: task.id !== kickoffId && movable(plan, task, today),
    })),
  };
}

export type RescheduleReceipt = { before: ScheduledTask; after: ScheduledTask };

/** Use the displayed old date as a precondition so stale proposals cannot overwrite a manual change. */
export function rescheduleTask(
  plan: PlanResponse, tasks: ScheduledTask[], change: TaskReschedule, today: string,
): RescheduleReceipt | undefined {
  const task = tasks.find((item) => item.id === change.taskId && item.planId === change.planId);
  if (!task || task.date !== change.from || !isCalendarDate(change.to) || change.to < today ||
      change.to === task.date || !movable(plan, task, today)) return;
  const destination = tasks.filter((item) => item.planId === task.planId && item.date === change.to);
  if (destination.some((item) => item.stepId === task.stepId && !item.skipped)) return;
  const order = destination.reduce((next, item) => Math.max(next, (item.order ?? 0) + 1), 0);
  return { before: task, after: { ...task, date: change.to, order, carriedFrom: undefined } };
}

export function undoRescheduleTask(
  plan: PlanResponse, tasks: ScheduledTask[], receipt: RescheduleReceipt, today: string,
): ScheduledTask | undefined {
  const current = tasks.find((item) => item.id === receipt.after.id && item.planId === receipt.after.planId);
  if (!current || current.stepId !== receipt.after.stepId || current.order !== receipt.after.order ||
      current.carriedFrom !== receipt.after.carriedFrom) return;
  const undo = rescheduleTask(plan, tasks, {
    planId: current.planId, taskId: current.id, from: receipt.after.date, to: receipt.before.date,
  }, today);
  return undo && { ...undo.after, order: receipt.before.order, carriedFrom: receipt.before.carriedFrom };
}
