import type { ChapterStatus, PlanPhase, PlanResponse, PlanStep, Recurrence, WorkKind } from "../features/goals/types";

/** One item on one day's list. */
export interface ScheduledTask {
  id: string;
  planId: string;
  /** The checkpoint (step) it works toward. */
  stepId: string;
  date: string;
  done: boolean;
  startedAt?: string;
  title?: string;
  description?: string;
  acceptance?: string;
  minutes?: number;
  /** session: a one-off item · occurrence: one run of a repeat. */
  kind?: "session" | "occurrence";
  /** The repeat this run belongs to (planId:stepId). */
  seriesId?: string;
  /** The rule date this run stands for; with seriesId it is unique. */
  occurrence?: string;
  /** A missed run. Never carried; the repeat is topped up at its end instead. */
  skipped?: boolean;
  /** Position in its day's list. */
  order?: number;
  /** The chapter (phase) this item belongs to. */
  chapterId?: string;
  /** Checking this item clears its checkpoint. */
  completesStep?: boolean;
  /** First day this item was planned for, when it has been carried to a later day. */
  carriedFrom?: string;
}

export interface WorkspaceData {
  plans: PlanResponse[];
  tasks: ScheduledTask[];
}
export const BACKUP_VERSION = 2;

export function localDate(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}
export function parseLocalDate(value: string): Date {
  const date = new Date(`${value}T00:00:00`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || !Number.isFinite(date.getTime()) || localDate(date) !== value)
    throw new Error("日期无效");
  return date;
}

const record = (v: unknown): Record<string, unknown> => {
  if (!v || typeof v !== "object" || Array.isArray(v)) throw new Error("数据格式无效");
  return v as Record<string, unknown>;
};
const string = (v: unknown): string => {
  if (typeof v !== "string") throw new Error("文本字段无效");
  return v;
};
const array = (v: unknown): unknown[] => {
  if (!Array.isArray(v)) throw new Error("列表字段无效");
  return v;
};
const bool = (v: unknown): boolean => {
  if (typeof v !== "boolean") throw new Error("状态字段无效");
  return v;
};
const dateString = (v: unknown) => (parseLocalDate(string(v)), v as string);
const int = (v: unknown, min: number, max: number) => typeof v === "number" && Number.isInteger(v) && v >= min && v <= max;
const posInt = (v: unknown, max: number) => {
  if (!int(v, 1, max)) throw new Error("数字字段无效");
  return v as number;
};
const optional = <T,>(v: unknown, read: (v: unknown) => T) => (v === undefined ? undefined : read(v));

function chapterStatus(v: unknown): ChapterStatus {
  if (!["locked", "current", "done", "skipped"].includes(string(v))) throw new Error("章节状态无效");
  return v as ChapterStatus;
}
function workKind(v: unknown): WorkKind {
  if (!["once", "habit"].includes(string(v))) throw new Error("关卡类型无效");
  return v as WorkKind;
}

export function validateRecurrence(value: unknown): Recurrence {
  const r = record(value);
  if (!["day", "week"].includes(string(r.every)) || !int(r.minutes, 1, 480)) throw new Error("重复规则无效");
  parseLocalDate(string(r.start));
  if (r.interval !== undefined && !int(r.interval, 1, 52)) throw new Error("重复间隔无效");
  if (r.timesPerPeriod !== undefined && !int(r.timesPerPeriod, 1, 7)) throw new Error("每周次数无效");
  const weekdays = r.weekdays === undefined ? undefined : array(r.weekdays);
  if (weekdays && (!weekdays.length || weekdays.some((d) => !int(d, 0, 6)) || new Set(weekdays).size !== weekdays.length)) throw new Error("重复星期无效");
  if (r.until !== undefined) parseLocalDate(string(r.until));
  if (r.count !== undefined && !int(r.count, 1, 1000)) throw new Error("重复次数无效");
  if (r.until === undefined && r.count === undefined) throw new Error("重复需要截止日期或总次数");
  return {
    every: r.every as Recurrence["every"], minutes: r.minutes as number, start: r.start as string,
    ...(r.interval !== undefined ? { interval: r.interval as number } : {}),
    ...(r.timesPerPeriod !== undefined ? { timesPerPeriod: r.timesPerPeriod as number } : {}),
    ...(weekdays ? { weekdays: weekdays as number[] } : {}),
    ...(r.until !== undefined ? { until: r.until as string } : {}),
    ...(r.count !== undefined ? { count: r.count as number } : {}),
    ...(r.source !== undefined ? { source: string(r.source) } : {}),
  };
}

function validateStep(value: unknown, seen: Set<string>): PlanStep {
  const s = record(value);
  if (!string(s.id) || seen.has(s.id as string) || !["Easy", "Medium", "Hard"].includes(string(s.difficulty)) ||
    !["Research", "Action", "Milestone", "Preparation"].includes(string(s.type)))
    throw new Error("关卡数据无效");
  seen.add(s.id as string);
  return {
    id: s.id as string,
    title: string(s.title),
    description: string(s.description),
    estimatedDuration: string(s.estimatedDuration),
    difficulty: s.difficulty,
    type: s.type,
    isBreakable: bool(s.isBreakable),
    ...(s.kind !== undefined ? { kind: workKind(s.kind) } : {}),
    ...(s.recurrence !== undefined ? { recurrence: validateRecurrence(s.recurrence) } : {}),
    ...(s.doneOn !== undefined ? { doneOn: dateString(s.doneOn) } : {}),
    ...(typeof s.frequency === "string" && s.frequency.trim() ? { frequency: s.frequency.trim() } : {}),
    ...(int(s.times, 1, 1000) ? { times: s.times as number } : {}),
    ...(s.children !== undefined ? { children: array(s.children).map((c) => validateStep(c, seen)) } : {}),
  } as PlanStep;
}

export function validatePlan(value: unknown): PlanResponse {
  const p = record(value);
  if (!string(p.id) || !string(p.goal) || typeof p.createdAt !== "number" || !Number.isFinite(p.createdAt))
    throw new Error("目标数据无效");
  const seen = new Set<string>();
  const phases: PlanPhase[] = array(p.phases).map((value) => {
    const phase = record(value);
    return {
      id: string(phase.id),
      title: string(phase.title),
      description: string(phase.description),
      duration: string(phase.duration ?? ""),
      steps: array(phase.steps).map((s) => validateStep(s, seen)),
      ...(phase.outcome !== undefined ? { outcome: string(phase.outcome) } : {}),
      ...(phase.estimatedDays !== undefined ? { estimatedDays: posInt(phase.estimatedDays, 365) } : {}),
      ...(phase.status !== undefined ? { status: chapterStatus(phase.status) } : {}),
      ...(phase.startedOn !== undefined ? { startedOn: dateString(phase.startedOn) } : {}),
      ...(phase.doneOn !== undefined ? { doneOn: dateString(phase.doneOn) } : {}),
    };
  });
  if (phases.filter((ph) => ph.status === "current").length > 1) throw new Error("同一目标只能有一个当前章节");
  // A goal fresh from the AI has no statuses yet: the first chapter is current, the rest locked.
  if (phases.length && !phases.some((ph) => ph.status)) phases.forEach((ph, i) => { ph.status = i === 0 ? "current" : "locked"; });
  let pace: PlanResponse["pace"];
  if (p.pace !== undefined) {
    const v = record(p.pace), weekdays = array(v.weekdays);
    if (!weekdays.length || weekdays.some((d) => !int(d, 0, 6)) || new Set(weekdays).size !== weekdays.length)
      throw new Error("每周可用日无效");
    pace = { dailyMinutes: posInt(v.dailyMinutes, 480), weekdays: weekdays as number[] };
  }
  return {
    id: p.id as string,
    goal: p.goal as string,
    summary: string(p.summary),
    motivationalQuote: string(p.motivationalQuote),
    createdAt: p.createdAt as number,
    phases,
    ...(p.parentId !== undefined ? { parentId: string(p.parentId) } : {}),
    ...(p.parentStepId !== undefined ? { parentStepId: string(p.parentStepId) } : {}),
    ...(pace ? { pace } : {}),
    ...(p.plannedThrough !== undefined ? { plannedThrough: dateString(p.plannedThrough) } : {}),
    ...(p.scheduledOn !== undefined ? { scheduledOn: dateString(p.scheduledOn) } : {}),
  };
}

function validateTask(value: unknown, plans: PlanResponse[]): ScheduledTask {
  const t = record(value), planId = string(t.planId), stepId = string(t.stepId);
  const has = (steps: PlanStep[]): boolean => steps.some((s) => s.id === stepId || has(s.children ?? []));
  if (!plans.some((p) => p.id === planId && p.phases.some((ph) => has(ph.steps))))
    throw new Error("清单引用的关卡不存在");
  if (t.kind !== undefined && !["session", "occurrence"].includes(string(t.kind))) throw new Error("清单类型无效");
  if (t.minutes !== undefined && !int(t.minutes, 1, 480)) throw new Error("分钟数无效");
  if (t.order !== undefined && !int(t.order, 0, 10000)) throw new Error("顺序无效");
  const startedAt = optional(t.startedAt, string);
  if (startedAt !== undefined && !Number.isFinite(Date.parse(startedAt))) throw new Error("开始记录无效");
  const task: ScheduledTask = { id: string(t.id), planId, stepId, date: dateString(t.date), done: bool(t.done) };
  const fields: Partial<ScheduledTask> = {
    startedAt,
    title: optional(t.title, string),
    description: optional(t.description, string),
    acceptance: optional(t.acceptance, string),
    minutes: t.minutes as number | undefined,
    kind: t.kind as ScheduledTask["kind"],
    seriesId: optional(t.seriesId, string),
    occurrence: optional(t.occurrence, dateString),
    skipped: optional(t.skipped, bool),
    order: t.order as number | undefined,
    chapterId: optional(t.chapterId, string),
    completesStep: optional(t.completesStep, bool),
    carriedFrom: optional(t.carriedFrom, dateString),
  };
  for (const [k, v] of Object.entries(fields)) if (v !== undefined) (task as unknown as Record<string, unknown>)[k] = v;
  return task;
}

/** A backup exported by this version: `{ version: 2, plans, tasks }`. Older formats are not read. */
export function parseBackup(value: unknown): WorkspaceData {
  const p = record(value);
  if (p.version !== BACKUP_VERSION) throw new Error("只支持当前版本导出的备份");
  const plans = array(p.plans).map(validatePlan);
  if (new Set(plans.map((x) => x.id)).size !== plans.length) throw new Error("目标标识重复");
  const tasks = array(p.tasks).map((t) => validateTask(t, plans));
  const runs = tasks.filter((t) => t.seriesId);
  if (new Set(runs.map((t) => `${t.seriesId}:${t.occurrence}`)).size !== runs.length || new Set(tasks.map((t) => t.id)).size !== tasks.length)
    throw new Error("清单重复");
  return { plans, tasks };
}
