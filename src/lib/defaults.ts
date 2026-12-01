/**
 * Defaults that let a goal become a day's list without questions.
 * Everything here is a guess the user can adjust later, never a required input.
 */
import type { Pace, PlanResponse } from "../features/goals/types";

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

/** One day's budget and available weekdays: from the goal text, else the nearest ancestor's pace, else 30′ every day. */
export function defaultPace(plan: PlanResponse, plans: PlanResponse[]): Pace {
  let inherited: Pace | undefined;
  for (let p: PlanResponse | undefined = plan; p && !inherited; p = plans.find((x) => x.id === p!.parentId))
    inherited = p.pace;
  const chain: string[] = [];
  for (let p: PlanResponse | undefined = plan; p; p = plans.find((x) => x.id === p!.parentId)) chain.push(p.goal);
  const guess = inferFromText(chain.join(" "));
  return {
    dailyMinutes: guess.dailyMinutes ?? inherited?.dailyMinutes ?? 30,
    weekdays: guess.weekdays.length !== 7 ? guess.weekdays : inherited?.weekdays ?? ALL,
  };
}

const WEEK = ["日", "一", "二", "三", "四", "五", "六"];
export function describePace(p: Pace) {
  const w = [...p.weekdays].sort();
  const when = w.length === 7 ? "每天" : w.join() === "1,2,3,4,5" ? "工作日" : w.join() === "0,6" ? "周末" : `周${[...p.weekdays].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7)).map((d) => WEEK[d]).join("、")}`;
  return `${when}约 ${p.dailyMinutes} 分钟`;
}
