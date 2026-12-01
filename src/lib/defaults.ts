/**
 * Defaults that let a goal become a plan without questions.
 * Everything here is a guess the user can adjust later, never a required input.
 */
import type { PlanResponse } from "../features/goals/types";
import type { DailySettings } from "./daily-plan";
import { localDate, parseLocalDate } from "./goal-data.ts";

const ALL = [1, 2, 3, 4, 5, 6, 0];
const round5 = (n: number) => Math.max(5, Math.round(n / 5) * 5);
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
const num = (s: string) => Number(s.replace("半", ".5")) || ({ 一: 1, 两: 2, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10 } as Record<string, number>)[s] || 0;
const N = "(\\d+(?:\\.\\d+)?|[一两二三四五六七八九十半])";

/** Read time budget and available days from how the goal was written, e.g. "每周五小时", "工作日每天半小时". */
export function inferFromText(text: string) {
  const weekdays = /工作日|周一到周五|weekdays?/i.test(text) ? [1, 2, 3, 4, 5] : /周末|weekends?/i.test(text) ? [6, 0] : ALL;
  let daily: number | undefined;
  const perDayMin = text.match(new RegExp(`(?:每天|每日|一天)\\s*${N}\\s*(?:分钟|分|min)`, "i"));
  const perDayHour = text.match(new RegExp(`(?:每天|每日|一天)\\s*${N}\\s*(?:个)?\\s*(?:小时|h|hours?)`, "i"));
  const perDayHalf = /(?:每天|每日)\s*半\s*(?:个)?\s*小时/.test(text);
  const perWeekHour = text.match(new RegExp(`(?:每周|一周|每星期)\\s*${N}\\s*(?:个)?\\s*(?:小时|h|hours?)`, "i"));
  if (perDayMin) daily = num(perDayMin[1]);
  else if (perDayHalf) daily = 30;
  else if (perDayHour) daily = num(perDayHour[1]) * 60;
  else if (perWeekHour) daily = (num(perWeekHour[1]) * 60) / weekdays.length;
  return { weekdays, dailyMinutes: daily ? clamp(round5(daily), 10, 240) : undefined };
}

/** Today → two weeks, rolling; budget from the goal text, else from the nearest planned ancestor, else 30′. */
export function defaultSettings(plan: PlanResponse, plans: PlanResponse[], today = new Date()): DailySettings {
  const start = localDate(today);
  const end = new Date(today);
  end.setDate(end.getDate() + 13);
  let inherited: PlanResponse["planning"];
  for (let p: PlanResponse | undefined = plan; p && !inherited; p = plans.find((x) => x.id === p!.parentId)) inherited = p.planning;
  const chain: string[] = [];
  for (let p: PlanResponse | undefined = plan; p; p = plans.find((x) => x.id === p!.parentId)) chain.push(p.goal);
  const guess = inferFromText(chain.join(" "));
  const dailyMinutes = guess.dailyMinutes ?? inherited?.dailyMinutes ?? 30;
  const weekdays = guess.weekdays.length !== 7 ? guess.weekdays : inherited?.weekdays ?? ALL;
  const keepDates = inherited && inherited.endDate >= start;
  return {
    startDate: keepDates && inherited!.startDate > start ? inherited!.startDate : start,
    endDate: keepDates ? inherited!.endDate : localDate(end),
    mode: "rolling",
    dailyMinutes,
    taskMinutes: Math.min(inherited?.taskMinutes ?? 30, dailyMinutes),
    weekdays,
    ...(inherited?.currentSituation ? { currentSituation: inherited.currentSituation } : {}),
    ...(inherited?.successCriteria ? { successCriteria: inherited.successCriteria } : {}),
  };
}

const WEEK = ["日", "一", "二", "三", "四", "五", "六"];
export function describeSettings(s: DailySettings) {
  const days = Math.round((parseLocalDate(s.endDate).getTime() - parseLocalDate(s.startDate).getTime()) / 86400000) + 1;
  const span = days % 7 === 0 ? `接下来 ${days / 7} 周` : `接下来 ${days} 天`;
  const w = [...s.weekdays].sort();
  const when = w.length === 7 ? "每天都行" : w.join() === "1,2,3,4,5" ? "工作日" : w.join() === "0,6" ? "周末" : `周${[...s.weekdays].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7)).map((d) => WEEK[d]).join("、")}`;
  return `${span}，每天约 ${s.dailyMinutes} 分钟，${when}`;
}
