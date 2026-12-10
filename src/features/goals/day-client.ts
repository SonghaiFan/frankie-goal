/** Client side of the split and chapter APIs: what is sent, and the calls. */
import type { Language, PlanPhase, PlanResponse, PlanStep } from "./types";
import type { ScheduledTask } from "@/lib/goal-data";
import { openRouterHeaders } from "@/lib/ai-settings";
import { addDays } from "@/lib/scheduler";
import { localDate } from "@/lib/goal-data";
import { checkpoints, chapterProgress, findPath, isCleared, type StepDraft } from "@/lib/days";

type History = { date: string; items: { title: string; done: boolean }[] }[];

export interface SplitRequest {
  language?: Language;
  goal: string;
  context?: string;
  chapter: { title: string; outcome?: string };
  /** Titles from the top-level checkpoint down to (not including) the step. */
  path: string[];
  step: { title: string; description?: string; estimatedDuration?: string };
  /** Cleared siblings, so the split does not redo them. */
  done: string[];
}

export interface ChapterRequest {
  language?: Language;
  goal: string;
  context?: string;
  mode: "open" | "extend";
  chapter: { title: string; outcome?: string; estimatedDays?: number; checkpoints?: { title: string; done: boolean }[] };
  path: { title: string; outcome?: string; status?: string; daysUsed: number; estimatedDays?: number }[];
  history: History;
}

function recent(plan: PlanResponse, tasks: ScheduledTask[], date: string): History {
  const out: History = [];
  for (let i = 7; i >= 1; i--) {
    const d = addDays(date, -i);
    const items = tasks.filter((t) => t.planId === plan.id && (t.date === d || t.carriedFrom === d));
    if (items.length) out.push({ date: d, items: items.map((t) => ({ title: t.title || "", done: t.done })) });
  }
  return out;
}

async function post<T>(url: string, body: unknown, signal?: AbortSignal, fallback = "Generation failed", apiKey?: string): Promise<T> {
  const r = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...openRouterHeaders(apiKey) },
    body: JSON.stringify(body),
    signal,
  });
  const json = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(json.error || fallback), { status: r.status });
  return json as T;
}

export interface FocusRequest {
  title: string;
  description: string;
  started: boolean;
  language?: Language;
}

export async function fetchFocusAction(task: FocusRequest, apiKey?: string) {
  const en = task.language === "en";
  const result = await post<{ action: string }>("/api/focus", task, AbortSignal.timeout(8000), en ? "Generation failed" : "生成失败", apiKey);
  if (typeof result.action !== "string" || !result.action.trim()) throw new Error(en ? "Couldn't generate a kickoff move" : "没有生成起步动作");
  return result.action.trim();
}

export async function fetchSplit(plan: PlanResponse, step: PlanStep, language: Language, apiKey?: string): Promise<StepDraft[]> {
  const where = findPath(plan, step.id);
  const parent = where?.path.at(-2);
  const siblings = parent?.children ?? where?.phase.steps ?? [];
  const req: SplitRequest = {
    language, goal: plan.goal, context: plan.context,
    chapter: { title: where?.phase.title ?? "", outcome: where?.phase.outcome },
    path: (where?.path.slice(0, -1) ?? []).map((s) => s.title),
    step: { title: step.title, description: step.description, estimatedDuration: step.estimatedDuration },
    done: siblings.filter((s) => s.id !== step.id && isCleared(s)).map((s) => s.title),
  };
  return (await post<{ steps: StepDraft[] }>("/api/split", req, AbortSignal.timeout(95_000), language === "en" ? "Generation failed" : "生成失败", apiKey)).steps;
}

export async function fetchChapter(plan: PlanResponse, chapter: PlanPhase, mode: "open" | "extend", tasks: ScheduledTask[], language: Language, apiKey?: string): Promise<StepDraft[]> {
  const today = localDate(new Date());
  const req: ChapterRequest = {
    language, goal: plan.goal, context: plan.context, mode,
    chapter: { title: chapter.title, outcome: chapter.outcome, estimatedDays: chapter.estimatedDays, checkpoints: checkpoints(chapter).map((s) => ({ title: s.title, done: isCleared(s) })) },
    path: plan.phases.map((p) => ({ title: p.title, outcome: p.outcome, status: p.status, daysUsed: chapterProgress(plan, p, tasks).days, estimatedDays: p.estimatedDays })),
    history: recent(plan, tasks, today),
  };
  return (await post<{ steps: StepDraft[] }>("/api/chapter", req, AbortSignal.timeout(95_000), language === "en" ? "Generation failed" : "生成失败", apiKey)).steps;
}
