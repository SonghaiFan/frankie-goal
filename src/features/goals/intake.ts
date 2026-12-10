import type { Language } from "./types";
import type { WorkspaceMutationEffect } from "@/lib/mutation-hook";

export const MAX_GOAL_LENGTH = 5000;
export const MAX_GOAL_CONTEXT = 4000;
export const MAX_INTAKE_MESSAGES = 17;

export type IntakeMessage = { role: "user" | "coach"; text: string };
/** Something the coach said about progress, shown after the first `after` messages. Never sent to the model. */
export type CoachRemark = { id: string; after: number; text: string };
export const MAX_REMARKS = 30;
/** The newest progress remarks, plus the coach's reasoning for the goal, which is never crowded out. */
export const trimRemarks = (remarks: CoachRemark[]) =>
  remarks.filter((remark, index) => remark.id.startsWith("why:") || index >= remarks.length - MAX_REMARKS);
export type GoalBrief = { goal: string; context: string };
export type TaskReschedule = { planId: string; taskId: string; from: string; to: string };
export type CoachProposal = TaskReschedule & { id: string };
export type CoachProgress = {
  today: string;
  chapterDone: number;
  chaptersTotal: number;
  checkpointsDone: number;
  checkpointsTotal: number;
  tasksDone: number;
  tasksTotal: number;
  items: { id: string; title: string; date: string; status: "todo" | "started" | "done" | "skipped"; canMove: boolean }[];
};
export type CoachThread = {
  id: string;
  planId?: string;
  messages: IntakeMessage[];
  draft: string;
  brief?: GoalBrief;
  pendingTaskId?: string;
  proposal?: CoachProposal;
  remarks?: CoachRemark[];
  /** Local CLI session IDs per provider so conversations can resume in-app or in terminal. */
  agentSessions?: Partial<Record<"claude" | "codex" | "gemini", string>>;
};
export type CoachPageContext = {
  screen: "today" | "goals" | "goal";
  todayLeft: number;
  goals: { id: string; title: string; status: "active" | "ready" | "done" | "skipped" }[];
};
export type CoachNavigate =
  | { target: "today" | "goals" | "new" }
  | { target: "goal"; goalId: string };
export type CoachGoal = GoalBrief & {
  chapter: string;
  checkpoints: string[];
  task?: { title: string; description: string };
  progress?: CoachProgress;
  page?: CoachPageContext;
};
export type IntakeReply =
  | { kind: "question"; text: string }
  | { kind: "review"; brief: GoalBrief }
  | { kind: "answer"; text: string; context: string; reschedule?: Omit<TaskReschedule, "planId">; reset?: boolean; navigate?: CoachNavigate };

export function isCalendarDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function validIntake(messages: unknown, language: unknown): messages is IntakeMessage[] {
  return (language === "zh" || language === "en") && Array.isArray(messages) &&
    messages.length > 0 && messages.length <= MAX_INTAKE_MESSAGES && messages.length % 2 === 1 &&
    messages.every((item, index) => item && item.role === (index % 2 === 0 ? "user" : "coach") &&
      typeof item.text === "string" && item.text.trim().length > 0 && item.text.length <= MAX_GOAL_LENGTH);
}

export async function askGoalCoach(
  messages: IntakeMessage[],
  language: Language,
  goal?: CoachGoal,
  ai?: { model?: string; effort?: "low" | "medium" | "high"; apiKey?: string },
): Promise<IntakeReply> {
  const apiKey = ai?.apiKey?.trim();
  const response = await fetch("/api/goal-coach", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(apiKey ? { "X-OpenRouter-Key": apiKey } : {}),
    },
    body: JSON.stringify({
      messages: messages.slice(-MAX_INTAKE_MESSAGES),
      language,
      goal,
      ...(ai ? { ai: { model: ai.model, effort: ai.effort } } : {}),
    }),
    signal: AbortSignal.timeout(40_000),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || (language === "en" ? "Coach glitched for a second—don't slack off, send it again." : "教练这边卡了一下，别偷懒，再发一次。"));
  return result;
}

export async function askLocalAgentCoach(params: {
  provider: "claude" | "codex" | "gemini";
  prompt: string;
  sessionId?: string;
  model?: string;
  effort?: "low" | "medium" | "high";
  language: Language;
  contextHint?: string;
}): Promise<{
  reply: string;
  sessionId: string | null;
  workspaceUpdated: boolean;
  createdPlanIds?: string[];
  lastEffect?: WorkspaceMutationEffect;
}> {
  const response = await fetch("/api/local-agent", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(params),
    signal: AbortSignal.timeout(130_000),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || (params.language === "en" ? "Local agent didn't answer—try again." : "本地 Agent 没回上来，重试。"));
  return result;
}
