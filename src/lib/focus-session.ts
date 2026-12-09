import { create } from "zustand";

export const FOCUS_DURATION_MS = 5 * 60_000;
const sessionKey = "frankie-goal.task-kickoff";
export type FocusSession = { taskId: string; action: string; endsAt: number };

function restoreFocus(): FocusSession | null {
  try {
    const saved = JSON.parse(sessionStorage.getItem(sessionKey) || "null");
    return saved && typeof saved.taskId === "string" && typeof saved.action === "string" &&
      Number.isFinite(saved.endsAt) ? saved : null;
  } catch {
    return null;
  }
}

export const useFocusSession = create<{ session: FocusSession | null }>(() => ({ session: restoreFocus() }));

export function setFocusSession(session: FocusSession | null) {
  useFocusSession.setState({ session });
  try {
    if (session) sessionStorage.setItem(sessionKey, JSON.stringify(session));
    else sessionStorage.removeItem(sessionKey);
  } catch { /* The current tab can still run a timer if storage is unavailable. */ }
}
