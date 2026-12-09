"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { inPlan } from "./days";
import { useFocusSession } from "./focus-session";
import { localDate } from "./goal-data";
import { nextAction } from "./next-action";
import { useStore } from "./store";

/**
 * How the coach is shown: full-screen stage, floating panel over a goal, or collapsed.
 */
export type CoachMode = "stage" | "float" | "closed";
export type Screen = "welcome" | "today" | "goals" | "goal" | "chat";

const VIEW = { stage: "stage", float: "chat", closed: "goal" } as const;

/** A goal that was just created: the Goal page takes focus to it once it is on screen. */
export const goalFocus: { id?: string } = {};
const CURRENT = "frankie-goal-current";

export function rememberGoal(id: string) {
  try { localStorage.setItem(CURRENT, id); } catch { /* Only a convenience. */ }
}
function rememberedGoal() {
  try { return localStorage.getItem(CURRENT); } catch { return null; }
}

function address(path: string, query: URLSearchParams) {
  const search = query.toString();
  return search ? `${path}?${search}` : path;
}

/**
 * One-focus-at-a-time screen router:
 * - welcome: cold start (0 goals, 0 chats) -> full-screen new-goal prompt
 * - today:   "/" when at least one goal is active -> pure today task list
 * - goals:   "/?tab=goals" (or "/" when only unscheduled goals/drafts exist) -> manage goals & drafts
 * - goal:    "/?goal=<id>" -> single goal detail & confirm/start (coach closed by default)
 * - chat:    "/?chat=<id|new>" -> full-screen conversation with coach
 */
export function useCoachRoute() {
  const path = usePathname();
  const params = useSearchParams();
  const chatId = params.get("chat");
  const goalId = params.get("goal");
  const tab = params.get("tab");
  const view = params.get("view");
  const plans = useStore((state) => state.plans);
  const threads = useStore((state) => state.coachThreads);
  const openingThreadId = useStore((state) => state.openingThreadId);
  const chatFocus = useStore((state) => state.chatFocus);
  const tasks = useStore((state) => state.tasks);
  const focusId = useFocusSession((state) => state.session?.taskId);

  const draftThreads = threads.filter((t) => !t.planId && t.id !== openingThreadId && (t.messages.length > 0 || t.draft.trim().length > 0));
  const hasScheduled = plans.some((p) => inPlan(p, tasks));
  const hasAny = plans.length > 0 || draftThreads.length > 0;

  const byId = (id?: string | null) => plans.find((item) => item.id === id);
  const lastGoal = byId(rememberedGoal()) ?? byId(threads.find((item) => byId(item.planId))?.planId) ?? plans[0];
  const named = chatId && chatId !== "new" ? threads.find((item) => item.id === chatId) : undefined;

  let screen: Screen;
  if (chatId) {
    screen = "chat";
  } else if (goalId && byId(goalId)) {
    screen = "goal";
  } else if (tab === "goals") {
    screen = "goals";
  } else if (tab === "today") {
    screen = "today";
  } else if (hasScheduled) {
    screen = "today";
  } else if (hasAny) {
    screen = "goals";
  } else {
    screen = "welcome";
  }

  let overviewPlan: (typeof plans)[number] | undefined = undefined;
  let overviewThread: (typeof threads)[number] | undefined = undefined;
  if (screen === "today" || screen === "goals") {
    if (chatFocus?.kind === "plan" && byId(chatFocus.id)) {
      overviewPlan = byId(chatFocus.id);
      overviewThread = overviewPlan ? threads.find((item) => item.planId === overviewPlan!.id) : undefined;
    } else if (chatFocus?.kind === "thread") {
      const focused = threads.find((item) => item.id === chatFocus.id);
      if (focused) {
        overviewPlan = byId(focused.planId);
        overviewThread = focused;
      }
    }
    if (!overviewPlan && !overviewThread) {
      if (lastGoal) {
        overviewPlan = lastGoal;
        overviewThread = threads.find((item) => item.planId === lastGoal.id);
      } else if (draftThreads[0]) {
        overviewThread = draftThreads[0];
      }
    }
  }

  const plan =
    screen === "goal" ? byId(goalId)
      : screen === "chat" ? byId(named?.planId)
        : screen === "today" || screen === "goals" ? overviewPlan : undefined;
  const thread =
    screen === "welcome" || chatId === "new"
      ? threads.find((item) => !item.planId && item.id === openingThreadId)
      : screen === "today" || screen === "goals"
        ? overviewThread
        : named ?? (plan ? threads.find((item) => item.planId === plan.id) : undefined);

  const mode: CoachMode =
    screen === "welcome" || screen === "chat" ? "stage"
      : view === VIEW.stage ? "stage"
        : view === VIEW.float ? "float" : "closed";

  const activeTask = plan
    ? nextAction(tasks.filter((task) => task.planId === plan.id), localDate(new Date()), focusId)
    : undefined;
  const taskId = tasks.find((task) => task.id === (params.get("task") ?? activeTask?.id) && task.planId === plan?.id)?.id;

  function coachHref(show: CoachMode) {
    const query = new URLSearchParams();
    if (screen === "today" || screen === "goals") {
      query.set("tab", screen);
      if (show !== "closed") query.set("view", VIEW[show]);
    } else if (plan) {
      query.set("goal", plan.id);
      const task = params.get("task");
      if (task) query.set("task", task);
      if (show !== "closed") query.set("view", VIEW[show]);
    } else {
      query.set("chat", thread?.id ?? chatId ?? "new");
    }
    return address(path, query);
  }

  function createThread() {
    const id = crypto.randomUUID();
    if (screen === "welcome" || chatId === "new") useStore.setState({ openingThreadId: id });
    else if (!plan) window.history.replaceState(null, "", address(path, new URLSearchParams({ chat: id })));
    return id;
  }

  return { screen, mode, hasAny, hasScheduled, plan, thread, draftThreads, taskId, coachHref, createThread };
}
