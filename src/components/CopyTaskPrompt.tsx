"use client";
import { Copy } from "lucide-react";
import { coachSay } from "@/lib/coach-feedback";
import { TaskType, type PlanResponse } from "@/features/goals/types";
import { findPath } from "@/lib/days";
import { getCopy } from "@/lib/i18n";
import { useStore } from "@/lib/store";

export function CopyTaskPrompt({ plan, stepId, title, description, acceptance, compact }: {
  plan?: PlanResponse; stepId: string; title: string; description?: string; acceptance?: string; compact?: boolean;
}) {
  const language = useStore((s) => s.language);
  const c = getCopy(language).researchPrompt;
  const location = plan && findPath(plan, stepId);
  const step = location?.path.at(-1);
  if (step?.type !== TaskType.Research) return null;

  async function copy() {
    const instructions = description || step?.description;
    const context = location && [location.phase.title, ...location.path.slice(0, -1).map(step => step.title)].join(" › ");
    const prompt = c.build({
      goal: plan?.goal,
      context,
      title,
      instructions,
      rationale: step?.rationale,
      acceptance,
    });
    try {
      await navigator.clipboard.writeText(prompt);
      coachSay(c.copiedToast);
    } catch {
      coachSay(c.copyFailedToast);
    }
  }
  return <button type="button" onClick={copy} title={c.btnLabel} aria-label={c.btnAria(title)}
    className="inline-flex shrink-0 items-center gap-1 rounded p-1 text-xs text-muted-foreground hover:text-paddle">
    <Copy size={15} aria-hidden />{!compact && c.btnLabel}
  </button>;
}
