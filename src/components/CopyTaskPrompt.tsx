"use client";
import { Copy } from "lucide-react";
import { coachSay } from "@/lib/coach-feedback";
import { TaskType, type PlanResponse } from "@/features/goals/types";
import { findPath } from "@/lib/days";

export function CopyTaskPrompt({ plan, stepId, title, description, acceptance, compact }: {
  plan?: PlanResponse; stepId: string; title: string; description?: string; acceptance?: string; compact?: boolean;
}) {
  const location = plan && findPath(plan, stepId);
  const step = location?.path.at(-1);
  if (step?.type !== TaskType.Research) return null;

  async function copy() {
    const instructions = description || step?.description;
    const context = location && [location.phase.title, ...location.path.slice(0, -1).map(step => step.title)].join(" › ");
    const prompt = [
      "请帮我研究下面的问题，并给出可核查、能用于下一步决策的结论。",
      plan && `整体目标：${plan.goal}`, context && `所在阶段：${context}`,
      `研究任务：${title}`, instructions && `研究范围：${instructions}`,
      step?.rationale && `为什么需要这项研究：${step.rationale}`, acceptance && `完成标准：${acceptance}`,
      "先给出结论，再列出关键证据和可核查的来源链接。说明尚未确认的信息，以及它会怎样影响结论。若无法查证，请明确说明。",
    ].filter(Boolean).join("\n");
    try {
      await navigator.clipboard.writeText(prompt);
      coachSay("研究提示词已复制，可以粘贴到 AI 对话里。");
    } catch {
      coachSay("复制失败，请允许浏览器访问剪贴板后重试。");
    }
  }
  return <button type="button" onClick={copy} title="复制研究提示词" aria-label={`复制研究提示词：${title}`}
    className="inline-flex shrink-0 items-center gap-1 rounded p-1 text-xs text-muted-foreground hover:text-paddle">
    <Copy size={15} aria-hidden />{!compact && "复制研究提示词"}
  </button>;
}
