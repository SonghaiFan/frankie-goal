import React, { useLayoutEffect, useRef, useState } from 'react';
import { ArrowDownRight, ChevronRight } from 'lucide-react';
import { PlanStep, Language } from '../types';
import { canBreakDown } from '@/lib/scheduler';
import { isHabit } from '@/lib/days';
import { TaskMarks } from './TaskMarks';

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
  /** Its next layer is unfolded beneath this row. */
  expanded?: boolean;
  /** What unfolds beneath the row: the next layer, or its loading / error state. */
  detail?: React.ReactNode;
}

const translations = {
  en: { decompose: "Break down", open: "Open breakdown of", close: "Fold", dig: "dig", steps: "steps" },
  zh: { decompose: "拆解", open: "展开拆解", close: "收起", dig: "往下拆", steps: "步" },
};

/**
 * One action. Hierarchy instead of chrome: bold title, muted meta.
 * Breakable rows are the click target themselves; a chevron appears on hover.
 * The row is the anchor of its own breakdown: the next layer unfolds in place beneath it,
 * so the row, its neighbours and everything above stay where they are.
 */
const PlanStepItem: React.FC<PlanStepItemProps> = ({ step, language, onBreakdown, disabled, child, action, muted, planned, expanded = false, detail }) => {
  const hasChild = Boolean(child);
  const t = translations[language];
  // A step sized for one sitting can still open an existing breakdown.
  const canDig = canBreakDown(step);
  const interactive = (canDig || hasChild || expanded) && !(disabled && !expanded);
  const duration = step.estimatedDuration && step.estimatedDuration !== '待估算' ? step.estimatedDuration : '';
  const toggle = useRef<HTMLDivElement>(null);
  const region = useRef<HTMLDivElement>(null);
  const regionId = `step-detail-${step.id}`;
  // Mounted on first open and then kept: folding contracts the same nodes, reopening shows them again.
  const [kept, setKept] = useState(expanded);
  if (expanded && !kept) setKept(true);
  // A folded layer is inert (React 18 has no `inert` prop); focus inside it returns to the row it hangs from.
  useLayoutEffect(() => {
    const layer = region.current;
    if (!layer) return;
    if (!expanded && layer.contains(document.activeElement)) toggle.current?.focus({ preventScroll: true });
    layer.inert = !expanded;
  }, [expanded]);

  return (
    <li className="step-node">
      <div className="step-row group relative -mx-3 flex flex-col sm:flex-row items-start gap-3 rounded-xl px-3 py-3 hover:bg-white/70" data-expanded={expanded ? "" : undefined}>
        <div
          ref={toggle}
          role={interactive ? 'button' : undefined}
          tabIndex={interactive ? 0 : undefined}
          aria-expanded={interactive ? expanded : undefined}
          aria-controls={interactive && kept ? regionId : undefined}
          aria-label={interactive ? `${expanded ? t.close : hasChild ? t.open : t.decompose} ${step.title}` : undefined}
          onKeyDown={(e) => { if ((e.key === 'Enter' || e.key === ' ') && interactive) { e.preventDefault(); onBreakdown(step.id); } }}
          onClick={() => interactive && onBreakdown(step.id)}
          className={`flex w-full sm:w-auto flex-1 min-w-0 gap-3 ${interactive ? 'cursor-pointer' : ''}`}
        >
          <TaskMarks shape="tile" type={step.type} recurring={isHabit(step)} difficulty={step.difficulty} language={language} />
          <div className="min-w-0 flex-1">
          <div className="flex items-baseline gap-2">
            <h3 className={`font-semibold leading-snug ${muted ? "text-muted-foreground line-through" : ""}`}>{step.title}</h3>
            {planned && (
              <span title={planned.done ? "今天这部分已做完" : "已排进计划"}
                className={`shrink-0 rounded-full px-1.5 text-[11px] font-bold ${planned.done ? "text-muted-foreground" : "bg-paddle-soft text-paddle"}`}>
                {planned.label}{planned.done ? " ✓" : ""}
              </span>
            )}

          </div>
          {step.description && <p className="mt-0.5 text-sm leading-relaxed text-muted-foreground">{step.description}</p>}
          {step.rationale && (
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
              <span className="font-semibold">{language === "en" ? "Why this step: " : "为什么做这一步："}</span>{step.rationale}
            </p>
          )}
          {step.kickoff?.trim() && (
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
              <span className="font-semibold">{language === "en" ? "5-minute kickoff: " : "5 分钟启动："}</span>{step.kickoff}
            </p>
          )}
          </div>
        </div>
        <div className="flex max-w-full flex-wrap items-center gap-2 pt-0.5 pl-12 sm:pl-0">
          {duration && <span className="text-xs tabular-nums text-muted-foreground">{duration}</span>}
          {action}
          {child ? (
            <button type="button" tabIndex={-1} onClick={() => interactive && onBreakdown(step.id)}
              title={`${expanded ? t.close : t.open} ${step.title}`}
              className="inline-flex items-center gap-1 rounded-full bg-paddle-soft px-2 py-0.5 text-xs font-bold tabular-nums text-paddle hover:bg-paddle hover:text-white">
              {child.done > 0 ? `${child.done}/${child.steps}` : child.steps} {t.steps}
              <ChevronRight size={13} className={`step-chevron ${expanded ? "rotate-90" : ""}`} />
            </button>
          ) : canDig && !disabled ? (
            <button type="button" tabIndex={-1} onClick={() => onBreakdown(step.id)} title={t.dig}
              className="inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-xs font-semibold text-ink/30 transition-colors group-hover:text-paddle">
              <ArrowDownRight size={14} />
              <span className="hidden md:inline opacity-0 transition-opacity group-hover:opacity-100">{t.dig}</span>
            </button>
          ) : null}
        </div>
      </div>
      {/* Always present, so opening animates the same wrapper from 0fr to 1fr and a reversal starts from where it is. */}
      <div className="step-detail" data-open={expanded ? "" : undefined}>
        <div ref={region} id={kept ? regionId : undefined} role={kept ? "region" : undefined} aria-label={kept ? step.title : undefined}
          className="step-detail-clip">
          {kept && detail}
        </div>
      </div>
    </li>
  );
};

export default PlanStepItem;
