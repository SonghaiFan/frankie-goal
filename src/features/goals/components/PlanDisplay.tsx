import React, { useState } from 'react';
import { Check, Copy, FileDown, Repeat } from 'lucide-react';
import { PlanResponse, Language, PlanStep } from '../types';
import PlanStepItem from './PlanStepItem';

interface PlanDisplayProps {
  plan: PlanResponse | null;
  language: Language;
  onBreakdown: (stepId: string) => void;
  isDecomposing?: boolean;
  decomposingTask?: string | null;
  isStreaming?: boolean;
  /** Trailing control per step (e.g. scheduling), revealed on hover. */
  stepAction?: (step: PlanStep) => React.ReactNode;
  /** A step's own decomposition, if it has one. */
  childOf?: (stepId: string) => { steps: number; done: number } | undefined;
}

const translations = {
  en: { summary: "Summary", recurring: "Recurring", phase: "Phase", copy: "Copy as Markdown", copied: "Copied", download: "Save JSON" },
  zh: { summary: "摘要", recurring: "循环", phase: "阶段", copy: "复制为 Markdown", copied: "已复制", download: "保存 JSON" },
};

const SkeletonStep = () => (
  <div className="py-3 space-y-2 animate-pulse" aria-hidden="true">
    <div className="h-4 w-2/3 rounded bg-ink/10" />
    <div className="h-3 w-1/2 rounded bg-ink/5" />
  </div>
);

const iconButton = "grid h-8 w-8 place-items-center rounded-lg text-muted-foreground hover:bg-ink/5 hover:text-ink";

/** Copy-as-Markdown and JSON download, icon-only. */
export const PlanExport: React.FC<{ plan: PlanResponse; language: Language }> = ({ plan, language }) => {
  const [copied, setCopied] = useState(false);
  const t = translations[language];
  const phases = plan.phases || [];
  const copy = () => {
    let md = `# ${plan.goal}\n\n`;
    if (plan.motivationalQuote) md += `> "${plan.motivationalQuote}"\n\n`;
    if (plan.summary) md += `## ${t.summary}\n${plan.summary}\n\n`;
    phases.forEach((phase, i) => {
      md += `### ${phase.isRecurring ? t.recurring : `${t.phase} ${i + 1}`}: ${phase.title}\n`;
      if (phase.duration) md += `*${phase.duration}*\n`;
      if (phase.description) md += `${phase.description}\n`;
      md += `\n`;
      (phase.steps || []).forEach((step) => {
        md += `- [ ] **${step.title}** (${step.estimatedDuration})\n`;
        if (step.description) md += `  ${step.description}\n`;
      });
      md += `\n`;
    });
    navigator.clipboard.writeText(md).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2000); });
  };
  const download = () => {
    const a = document.createElement('a');
    a.href = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(plan, null, 2));
    a.download = `protocol-${plan.id.slice(0, 8)}.json`;
    document.body.appendChild(a); a.click(); a.remove();
  };
  return (
    <div className="flex">
      <button type="button" onClick={copy} className={iconButton} aria-label={copied ? t.copied : t.copy} title={copied ? t.copied : t.copy}>
        {copied ? <Check size={15} className="text-paddle" /> : <Copy size={15} />}
      </button>
      <button type="button" onClick={download} className={iconButton} aria-label={t.download} title={t.download}>
        <FileDown size={15} />
      </button>
    </div>
  );
};

const PlanDisplay: React.FC<PlanDisplayProps> = ({ plan, language, onBreakdown, isDecomposing = false, decomposingTask, isStreaming = false, stepAction, childOf }) => {
  if (!plan) return null;
  const t = translations[language];
  const phases = plan.phases || [];
  const showPhases = phases.length > 1 || phases.some((p) => p.isRecurring);
  const hasSteps = phases.some((p) => p.steps?.length);
  // Older manual goals stored a placeholder sentence as their summary.
  const summary = plan.summary === '手动创建的目标，可添加行动并安排日期。' ? '' : plan.summary;

  return (
    <div className="relative">
      {isDecomposing && (
        <div role="status" className="fixed inset-0 z-50 grid place-items-center bg-paper/80 backdrop-blur animate-fade-in">
          <div className="text-center max-w-sm px-6">
            <div className="mx-auto mb-6 h-10 w-10 rounded-full border-[3px] border-ink/10 border-t-paddle animate-spin" />
            <p className="text-xl font-bold">{decomposingTask}</p>
          </div>
        </div>
      )}

      <div className={`space-y-10 transition-opacity ${isDecomposing ? 'opacity-30 pointer-events-none' : ''}`}>
        {(summary || plan.motivationalQuote) && (
          <div className="max-w-2xl space-y-3">
            {summary && <p className="text-lg leading-relaxed text-ink/80">{summary}</p>}
            {plan.motivationalQuote && <p className="text-sm italic text-muted-foreground">“{plan.motivationalQuote}”</p>}
          </div>
        )}

        {phases.map((phase, index) => {
          const showSkeleton = isStreaming && (index === phases.length - 1 || (phase.steps || []).length === 0);
          return (
            <section key={phase.id || `phase-${index}`} className="animate-fade-in">
              {showPhases && (
                <header className="mb-3 flex items-baseline gap-3">
                  <span className="w-6 shrink-0 text-xs font-bold tabular-nums text-paddle">
                    {phase.isRecurring ? <Repeat size={13} className="inline" aria-label={t.recurring} /> : String(index + 1).padStart(2, '0')}
                  </span>
                  <div className="min-w-0">
                    <h2 className="text-xl font-bold tracking-tight">{phase.title}</h2>
                    {(phase.duration || phase.description) && (
                      <p className="mt-1 text-sm text-muted-foreground">{[phase.duration, phase.description].filter(Boolean).join(' · ')}</p>
                    )}
                  </div>
                </header>
              )}
              <ol className={showPhases ? 'pl-9' : ''}>
                {(phase.steps || []).map((step, sIdx) => (
                  <PlanStepItem
                    key={step.id || `temp-step-${sIdx}`}
                    step={step}
                    language={language}
                    onBreakdown={onBreakdown}
                    disabled={isDecomposing || isStreaming}
                    child={childOf?.(step.id)}
                    action={stepAction?.(step)}
                  />
                ))}
                {showSkeleton && <li><SkeletonStep /></li>}
              </ol>
            </section>
          );
        })}
      </div>
    </div>
  );
};

export default PlanDisplay;
