import type { ScheduledTask } from "./goal-data";
// Choose only work whose start date and dependencies allow it. Never label a missed day as failure.
// Order: already started → today's milestone → today's habit run → slipped/overdue sessions → today's sessions.
// Habit runs only count on their own day; a missed one is skipped, not carried.
const rank = (t: ScheduledTask) =>
  t.startedAt ? 0 : t.kind === "milestone" ? 1 : t.kind === "occurrence" ? 2 : 3;
export function nextAction(tasks: ScheduledTask[], today: string) {
  return tasks.filter((t) => !t.done && !t.skipped && t.date <= today &&
    (t.kind !== "occurrence" || t.date === today) &&
    (!t.dependsOn?.length || t.dependsOn.every((id) => tasks.some((p) => p.id === id && p.done))))
    .sort((a, b) => rank(a) - rank(b) || a.date.localeCompare(b.date))[0];
}
