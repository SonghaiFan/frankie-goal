import type { ScheduledTask } from "./goal-data";
import { byDayOrder, isStale } from "./days.ts";
// The first unchecked item of today's list: something already started, else in list order.
// Habit runs only count on their own day; old leftovers wait at the end of the list and are never picked.
export function nextAction(tasks: ScheduledTask[], today: string) {
  const order = byDayOrder(today);
  return tasks.filter((t) => !t.done && !t.skipped && t.date <= today && !isStale(t, today) &&
    (t.kind !== "occurrence" || t.date === today))
    .sort((a, b) => (a.startedAt ? 0 : 1) - (b.startedAt ? 0 : 1) || a.date.localeCompare(b.date) || order(a, b))[0];
}
