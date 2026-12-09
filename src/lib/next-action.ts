import type { ScheduledTask } from "./goal-data";
import type { PlanResponse } from "../features/goals/types";
import { byDayOrder, chapterCleared, currentChapter, findPath, isCleared, isStale, needsPlanning, restDay } from "./days.ts";
// The first unchecked item of today's list: something already started, else in list order.
// Habit runs only count on their own day; old leftovers wait at the end of the list and are never picked.
export function nextAction(tasks: ScheduledTask[], today: string, focusId?: string) {
  const order = byDayOrder(today);
  return tasks.filter((t) => !t.done && !t.skipped && t.date <= today && !isStale(t, today) &&
    (t.kind !== "occurrence" || t.date === today))
    .sort((a, b) => Number(b.id === focusId) - Number(a.id === focusId) ||
      Number(Boolean(b.startedAt)) - Number(Boolean(a.startedAt)) || a.date.localeCompare(b.date) || order(a, b))[0];
}

export const planningToday = (plans: PlanResponse[], tasks: ScheduledTask[], today: string) =>
  plans.some((plan) => {
    const chapter = currentChapter(plan);
    return chapter && !chapterCleared(chapter) && !restDay(plan, today) && needsPlanning(plan, tasks, today);
  });

/** Only one-off work can move ahead. Recurring runs keep their calendar dates. */
export function nextFutureAction(plans: PlanResponse[], tasks: ScheduledTask[], today: string) {
  return tasks.filter((task) => {
    if (task.date <= today || task.done || task.skipped || task.kind === "occurrence" || task.seriesId) return false;
    const plan = plans.find((p) => p.id === task.planId);
    if (!plan) return false;
    const where = findPath(plan, task.stepId);
    return where && where.phase.id === currentChapter(plan)?.id && !where.path.some(isCleared);
  }).sort((a, b) => a.date.localeCompare(b.date) || byDayOrder(a.date)(a, b))[0];
}

export function pullNextAction(plans: PlanResponse[], tasks: ScheduledTask[], today: string) {
  if (nextAction(tasks, today) || planningToday(plans, tasks, today)) return;
  const next = nextFutureAction(plans, tasks, today);
  if (!next) return;
  const order = tasks.reduce((n, task) =>
    task.date === today && task.planId === next.planId ? Math.max(n, (task.order ?? 0) + 1) : n, 0);
  return tasks.map((task) => task.id === next.id ? { ...task, date: today, order } : task);
}
