import React from 'react';
import { ArrowDownRight, ChevronRight } from 'lucide-react';
import { PlanStep, Language } from '../types';
import { canBreakDown } from '@/lib/scheduler';

interface PlanStepItemProps {
  step: PlanStep;
  language: Language;
  onBreakdown: (stepId: string) => void;
  disabled?: boolean;
  /** The step's own breakdown, if dug already: the row opens it instead of generating one. */
  child?: { steps: number; done: number };
  /** Trailing control (scheduling), kept outside the row's click target. */
  action?: React.ReactNode;
  /** Cleared: shown struck through. */
  muted?: boolean;
  /** Already in the plan: when it comes up ("今天", "明天", "12/04"); `done` once today's part is checked. */
  planned?: { label: string; done: boolean };
}

const translations = {
  en: { decompose: "Break down", open: "Open breakdown of", dig: "dig", steps: "steps" },
  zh: { decompose: "拆解", open: "打开拆解", dig: "往下拆", steps: "步" },
};

/**
 * One action. Hierarchy instead of chrome: bold title, muted meta.
 * Breakable rows are the click target themselves; a chevron appears on hover.
 */
const PlanStepItem: React.FC<PlanStepItemProps> = ({ step, language, onBreakdown, disabled, child, action, muted, planned }) => {
  const hasChild = Boolean(child);
  const t = translations[language];
  // Two hours or less is one sitting: no digging, but an existing breakdown still opens.
  const canDig = canBreakDown(step);
  const interactive = (canDig || hasChild) && !disabled;
  const duration = step.estimatedDuration && step.estimatedDuration !== '待估算' ? step.estimatedDuration : '';

  return (
    <li className="group relative -mx-3 flex flex-col sm:flex-row items-start gap-3 rounded-xl px-3 py-3 hover:bg-white/70">
      <div
        role={interactive ? 'button' : undefined}
        tabIndex={interactive ? 0 : undefined}
        aria-label={interactive ? `${hasChild ? t.open : t.decompose} ${step.title}` : undefined}
        onKeyDown={(e) => { if ((e.key === 'Enter' || e.key === ' ') && interactive) { e.preventDefault(); onBreakdown(step.id); } }}
        onClick={() => interactive && onBreakdown(step.id)}
        className={`w-full sm:w-auto flex-1 min-w-0 ${interactive ? 'cursor-pointer' : ''}`}
      >
        <div className="flex items-baseline gap-2">
          <h3 className={`font-semibold leading-snug ${muted ? "text-muted-foreground line-through" : ""}`}>{step.title}</h3>
          {planned && (
            <span title={planned.done ? "今天这部分已做完" : "已排进计划"}
              className={`shrink-0 rounded-full px-1.5 text-[11px] font-bold ${planned.done ? "text-muted-foreground" : "bg-paddle-soft text-paddle"}`}>
              {planned.label}{planned.done ? " ✓" : ""}
            </span>
          )}

        </div>
        {step.description && <p className="mt-0.5 text-sm leading-relaxed text-muted-foreground line-clamp-2 group-hover:line-clamp-none">{step.description}</p>}
      </div>
      <div className="flex max-w-full flex-wrap items-center gap-2 pt-0.5">
        {duration && <span className="text-xs tabular-nums text-muted-foreground">{duration}</span>}
        {action}
        {child ? (
          <button type="button" tabIndex={-1} onClick={() => !disabled && onBreakdown(step.id)}
            title={`${t.open} ${step.title}`}
            className="inline-flex items-center gap-1 rounded-full bg-paddle-soft px-2 py-0.5 text-xs font-bold tabular-nums text-paddle hover:bg-paddle hover:text-white">
            {child.done > 0 ? `${child.done}/${child.steps}` : child.steps} {t.steps}
            <ChevronRight size={13} />
          </button>
        ) : canDig && !disabled ? (
          <button type="button" tabIndex={-1} onClick={() => onBreakdown(step.id)} title={t.dig}
            className="inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-xs font-semibold text-ink/30 transition-colors group-hover:text-paddle">
            <ArrowDownRight size={14} />
            <span className="hidden md:inline opacity-0 transition-opacity group-hover:opacity-100">{t.dig}</span>
          </button>
        ) : null}
      </div>
    </li>
  );
};

export default PlanStepItem;
