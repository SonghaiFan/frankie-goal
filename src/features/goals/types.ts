export type Language = "en" | "zh";

export const Difficulty = {
  Easy: "Easy",
  Medium: "Medium",
  Hard: "Hard",
} as const;
export type Difficulty = (typeof Difficulty)[keyof typeof Difficulty];

export const TaskType = {
  Research: "Research",
  Action: "Action",
  Milestone: "Milestone",
  Preparation: "Preparation",
} as const;
export type TaskType = (typeof TaskType)[keyof typeof TaskType];

export interface PlanStep {
  id: string;
  title: string;
  description: string;
  rationale?: string;
  /** A concrete first move for the five-minute kickoff. */
  kickoff?: string;
  estimatedDuration: string; // e.g., "1 hour", "1.5 hours"
  difficulty: Difficulty;
  type: TaskType;
  isBreakable: boolean; // True if this task can be further decomposed into a sub-protocol
  /** once: cleared once · habit: a repeat with an AI-decided count. Absent = once. */
  kind?: WorkKind;
  /** Repeat rule (set from frequency + times when the goal is prepared). */
  recurrence?: Recurrence;
  /** AI wording of a repeat, e.g. "每周一次"; turned into `recurrence` on the client. */
  frequency?: string;
  /** AI-decided total runs of a repeat (e.g. 5); 0 or absent for a one-off. */
  times?: number;
  /** When this checkpoint (关卡) was cleared, YYYY-MM-DD. */
  doneOn?: string;
  /** The ordered pieces it was split into; split until every leaf is ≤ 1 hour. */
  children?: PlanStep[];
}

/** once: a checkpoint cleared once · habit: repeat by rule until done N times. */
export type WorkKind = "once" | "habit";

export interface Recurrence {
  every: "day" | "week";
  /** Every N days / weeks. Default 1. */
  interval?: number;
  /** For weekly rules without fixed weekdays: how many times per week. */
  timesPerPeriod?: number;
  /** Fixed weekdays, 0 = Sunday. */
  weekdays?: number[];
  /** Minutes per occurrence. */
  minutes: number;
  start: string;
  /** End by date… */
  until?: string;
  /** …or by total count. One of until / count is required (habits must be completed in full). */
  count?: number;
  /** The original wording, e.g. "每周三次". */
  source?: string;
}

export interface PlanPhase {
  id: string;
  title: string; // e.g., "Phase 1: Conditioning"
  description: string;
  duration: string; // e.g., "Weeks 1-4"
  steps: PlanStep[];
  /** A phase is a chapter. Pass criterion, e.g. "能不停跑完 5 公里". */
  outcome?: string;
  /** Rough length, only for drawing progress. */
  estimatedDays?: number;
  /** Set when the goal is prepared: first chapter current, the rest locked. */
  status?: ChapterStatus;
  startedOn?: string;
  doneOn?: string;
}

export type ChapterStatus = "locked" | "current" | "done" | "skipped";

/** How much one day holds, inferred from the goal text. */
export interface Pace {
  dailyMinutes: number;
  weekdays: number[];
}

export interface PlanResponse {
  id: string; // Unique ID for the plan itself
  goal: string;
  context?: string;
  summary: string;
  motivationalQuote: string;
  phases: PlanPhase[];
  pace?: Pace;
  /** When the goal was sent to the plan. Goals are overviews until then. */
  scheduledOn?: string;
  /** The last date whose to-do list was confirmed. */
  plannedThrough?: string;
  createdAt: number;
}
