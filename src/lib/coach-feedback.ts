import { create } from "zustand";

type CoachAction = { label: string; run: () => void };
/** `planId` and `remarkId` tie a line to the remark kept in that goal's conversation. */
export type FeedbackOptions = { action?: CoachAction; onDismiss?: () => void; planId?: string; remarkId?: string };
type CoachNotice = FeedbackOptions & { id: number; text: string };

export const useCoachFeedback = create<{ notices: CoachNotice[] }>(() => ({
  notices: [],
}));

let nextNotice = 0;
export function coachSay(text: string, options: FeedbackOptions = {}) {
  const notice = { id: ++nextNotice, text, ...options };
  useCoachFeedback.setState(({ notices }) => {
    const waiting = notices.filter(item => item.action);
    return { notices: notice.onDismiss ? [notice, ...waiting] : [...waiting, notice] };
  });
}

export function dismissCoachNotice(id: number, accept = false) {
  const notice = useCoachFeedback.getState().notices.find(item => item.id === id);
  if (!notice) return;
  useCoachFeedback.setState(({ notices }) => ({ notices: notices.filter(item => item.id !== id) }));
  if (accept) notice.action?.run();
  else notice.onDismiss?.();
}

/** Confirmation through the coach's speech bubble instead of browser dialogs. */
export function ask(question: string, confirmLabel = "确认"): Promise<boolean> {
  return new Promise((resolve) => {
    coachSay(question, { action: { label: confirmLabel, run: () => resolve(true) }, onDismiss: () => resolve(false) });
  });
}
