"use client";
import { Copy } from "lucide-react";
import { toast } from "sonner";
import type { PlanResponse } from "@/features/goals/types";
import { findPath } from "@/lib/days";

export function CopyTaskPrompt({ plan, stepId, title, description, acceptance, compact }: {
  plan?: PlanResponse; stepId: string; title: string; description?: string; acceptance?: string; compact?: boolean;
}) {
  async function copy() {
    const location = plan && findPath(plan, stepId);
    const instructions = description || location?.path.at(-1)?.description;
    const context = location && [location.phase.title, ...location.path.slice(0, -1).map(step => step.title)].join(" › ");
    const prompt = [
      "请帮我完成下面这项任务，直接给出可以使用的成果。",
      plan && `整体目标：${plan.goal}`, context && `所在阶段：${context}`,
      `当前任务：${title}`, instructions && `任务要求：${instructions}`, acceptance && `完成标准：${acceptance}`,
      "如果缺少完成任务必需的材料，请告诉我需要补充什么。需要我亲自执行的部分，请单独列出。",
    ].filter(Boolean).join("\n");
    try {
      await navigator.clipboard.writeText(prompt);
      toast.success("已复制提示词，可以粘贴到 AI 对话里。");
    } catch {
      toast.error("复制失败，请允许浏览器访问剪贴板后重试。");
    }
  }
  return <button type="button" onClick={copy} title="复制提示词" aria-label={`复制提示词：${title}`}
    className="inline-flex shrink-0 items-center gap-1 rounded p-1 text-xs text-muted-foreground hover:text-paddle">
    <Copy size={15} />{!compact && "复制提示词"}
  </button>;
}
