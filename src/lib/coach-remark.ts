import { MAX_GOAL_LENGTH, trimRemarks } from "@/features/goals/intake";
import type { Language, PlanResponse } from "@/features/goals/types";
import { coachSay, type FeedbackOptions } from "./coach-feedback";
import { getCopy } from "./i18n";
import { useStore } from "./store";

/**
 * The coach comments on a goal: said now, and kept in that goal's conversation.
 * A line with a fixed `id` is said again at the end rather than kept twice.
 */
export function coachRemark(planId: string, text: string, options: FeedbackOptions = {}, id: string = crypto.randomUUID()) {
  const state = useStore.getState();
  const thread = state.coachThreads.find((item) => item.planId === planId)
    ?? { id: crypto.randomUUID(), planId, messages: [], draft: "" };
  const remark = { id, after: thread.messages.length, text };
  state.saveCoachThread({ ...thread, remarks: trimRemarks([...(thread.remarks ?? []).filter((item) => item.id !== id), remark]) });
  coachSay(text, { ...options, planId, remarkId: id });
}

const reasonId = (planId: string) => `why:${planId}`;

/** Why the goal was broken down this way (the first-principles summary), in the coach's words. */
export function explainGoal(plan: PlanResponse, language: Language) {
  const text = `${getCopy(language).coach.whyPrefix}${plan.summary.trim()}`;
  coachRemark(plan.id, text.slice(0, MAX_GOAL_LENGTH), {}, reasonId(plan.id));
}
