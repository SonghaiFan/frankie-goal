import React, { useState } from 'react';
import { Check, Copy, FileDown } from 'lucide-react';
import { PlanResponse, Language, PlanStep } from '../types';
import { coachSay } from '@/lib/coach-feedback';
import { getCopy } from '@/lib/i18n';

const iconButton = "grid h-8 w-8 place-items-center rounded-lg text-muted-foreground hover:bg-ink/5 hover:text-ink";

/** Copy-as-Markdown and JSON download, icon-only. */
export const PlanExport: React.FC<{ plan: PlanResponse; language: Language }> = ({ plan, language }) => {
  const [copied, setCopied] = useState(false);
  const t = getCopy(language).plan;
  const phases = plan.phases || [];
  const copy = () => {
    let md = `# ${plan.goal}\n\n`;
    if (plan.motivationalQuote) md += `> "${plan.motivationalQuote}"\n\n`;
    if (plan.summary) md += `## ${t.exportSummary}\n${plan.summary}\n\n`;
    phases.forEach((phase, i) => {
      md += `### ${t.exportPhase} ${i + 1}: ${phase.title}\n`;
      if (phase.duration) md += `*${phase.duration}*\n`;
      if (phase.description) md += `${phase.description}\n`;
      md += `\n`;
      const write = (steps: PlanStep[], depth: number) => steps.forEach((step) => {
        const pad = "  ".repeat(depth);
        md += `${pad}- [${step.doneOn ? "x" : " "}] **${step.title}** (${step.estimatedDuration})\n`;
        if (step.description) md += `${pad}  ${step.description}\n`;
        if (step.kickoff) md += `${pad}  ${t.exportKickoff}: ${step.kickoff}\n`;
        if (step.children) write(step.children, depth + 1);
      });
      write(phase.steps || [], 0);
      md += `\n`;
    });
    navigator.clipboard.writeText(md).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
      coachSay(t.exportCopiedToast);
    }).catch(() => coachSay(t.exportCopyFailed));
  };
  const download = () => {
    const a = document.createElement('a');
    a.href = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(plan, null, 2));
    a.download = `protocol-${plan.id.slice(0, 8)}.json`;
    document.body.appendChild(a); a.click(); a.remove();
    coachSay(t.exportDownloadedToast);
  };
  return (
    <div className="flex">
      <button type="button" onClick={copy} className={iconButton} aria-label={copied ? t.exportCopied : t.exportCopy} title={copied ? t.exportCopied : t.exportCopy}>
        {copied ? <Check size={15} className="text-paddle" /> : <Copy size={15} />}
      </button>
      <button type="button" onClick={download} className={iconButton} aria-label={t.exportDownload} title={t.exportDownload}>
        <FileDown size={15} />
      </button>
    </div>
  );
};
