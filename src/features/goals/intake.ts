import type { Language } from "./types";

export const MAX_GOAL_LENGTH = 5000;
export const MAX_GOAL_CONTEXT = 4000;
export const MAX_INTAKE_MESSAGES = 17;

export type IntakeMessage = { role: "user" | "coach"; text: string };
export type GoalBrief = { goal: string; context: string };
export type IntakeReply =
  | { kind: "question"; text: string }
  | { kind: "review"; brief: GoalBrief };

export function validIntake(messages: unknown, language: unknown): messages is IntakeMessage[] {
  return (language === "zh" || language === "en") && Array.isArray(messages) &&
    messages.length > 0 && messages.length <= MAX_INTAKE_MESSAGES && messages.length % 2 === 1 &&
    messages.every((item, index) => item && item.role === (index % 2 === 0 ? "user" : "coach") &&
      typeof item.text === "string" && item.text.trim().length > 0 && item.text.length <= MAX_GOAL_LENGTH);
}

export async function askGoalCoach(messages: IntakeMessage[], language: Language): Promise<IntakeReply> {
  const response = await fetch("/api/goal-coach", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ messages, language }),
    signal: AbortSignal.timeout(40_000),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || "教练暂时没回复，请重试。");
  return result;
}
