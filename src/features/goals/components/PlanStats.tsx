import { isCleared, isHabit, walk } from "@/lib/days";
import { effortMinutes, targetCount } from "@/lib/scheduler";
import { useStore } from "@/lib/store";
import { Difficulty, TaskType, type Language, type PlanResponse, type PlanStep } from "../types";
import { difficultyLabel, LevelBars, taskTypeLabel, TypeIcon } from "./TaskMarks";

const minutesPerRun = (step: PlanStep) =>
  (isHabit(step) && step.recurrence ? step.recurrence.minutes : effortMinutes(step.estimatedDuration)) ?? 0;

const plannedRuns = (step: PlanStep) =>
  isHabit(step) ? (step.recurrence ? targetCount(step.recurrence) : step.times ?? 1) : 1;

function Fact({ label, value, unit, note, children }: {
  label: string; value: string | number; unit?: string; note?: string; children?: React.ReactNode;
}) {
  return (
    <div className="fact">
      <dt>{label}</dt>
      <dd>
        <span className="fact-value">{value}{unit && <small> {unit}</small>}</span>
        {note && <span className="fact-note">{note}</span>}
        {children}
      </dd>
    </div>
  );
}

/** The goal in numbers; the row beneath totals the marks on the tasks and so explains them. */
export function PlanStats({ plan, language }: { plan: PlanResponse; language: Language }) {
  const tasks = useStore((s) => s.tasks);
  const steps = plan.phases.filter(phase => phase.status !== "skipped")
    .flatMap(phase => [...walk(phase.steps)].map(({ step }) => step))
    .filter(step => !step.children?.length);
  if (!steps.length) return null;
  const en = language === "en";
  const checkpoints = steps.filter(step => !isHabit(step));
  const done = checkpoints.filter(isCleared).length;
  const total = checkpoints.length;
  const progressLabel = en ? "Checkpoints" : "关卡";

  const minutes = steps.reduce((sum, step) => sum + minutesPerRun(step) * plannedRuns(step), 0);
  // What is still open: nothing under a cleared step, and for a repeat only the runs not yet done.
  const open = (list: PlanStep[]): PlanStep[] =>
    list.flatMap(step => isCleared(step) ? [] : step.children?.length ? open(step.children) : [step]);
  const left = plan.phases.filter(phase => phase.status !== "skipped").flatMap(phase => open(phase.steps)).reduce((sum, step) => {
    const ran = isHabit(step) ? tasks.filter(task => task.planId === plan.id && task.stepId === step.id && task.done).length : 0;
    return sum + minutesPerRun(step) * Math.max(0, plannedRuns(step) - ran);
  }, 0);
  const hours = (value: number) => Math.round(value / 6) / 10;
  const inHours = minutes >= 60;
  const timeUnit = inHours ? (en ? "h" : "小时") : (en ? "min" : "分钟");
  const time = (value: number) => inHours ? hours(value) : Math.round(value);

  const estimatedDays = plan.phases.filter(phase => phase.status !== "skipped")
    .reduce((sum, phase) => sum + (phase.estimatedDays ?? 0), 0);
  const activeDays = new Set(tasks.filter(task => task.planId === plan.id && task.done).map(task => task.date)).size;
  const habits = steps.length - total;

  return (
    <section aria-label={en ? "Fact sheet" : "目标数字"} className="fact-sheet">
      <dl className="facts">
        {total > 0 && (
          <Fact label={progressLabel} value={done} unit={`/ ${total}`}>
            <span role="progressbar" aria-label={progressLabel} aria-valuemin={0} aria-valuemax={total} aria-valuenow={done} className="fact-bar">
              <span style={{ width: `${100 * done / total}%` }} />
            </span>
          </Fact>
        )}
        {minutes > 0 && (
          // Later chapters are only broken down on arrival, so this counts what is on the page.
          <Fact label={en ? "Effort left" : "还要投入"} value={time(left)} unit={timeUnit}
            note={en ? `of ${time(minutes)} ${timeUnit} broken down` : `已拆出 ${time(minutes)} ${timeUnit}`} />
        )}
        {estimatedDays > 0 && (
          <Fact label={en ? "Timeline" : "周期"} value={estimatedDays} unit={en ? "days" : "天"}
            note={en ? `${activeDays} active so far` : `动手了 ${activeDays} 天`} />
        )}
        {habits > 0 && <Fact label={en ? "Repeats" : "重复练习"} value={habits} unit={en ? "" : "项"} />}
      </dl>
      <ul aria-label={en ? "Task mix" : "任务分布"} className="fact-legend">
        {[
          ...Object.values(TaskType).map((type) => ({
            key: type,
            type,
            recurring: false,
            count: steps.filter((step) => !isHabit(step) && step.type === type).length,
          })),
          {
            key: "Recurring",
            type: TaskType.Action,
            recurring: true,
            count: habits,
          },
        ]
          .filter((item) => item.count > 0)
          .map(({ key, type, recurring, count }) => (
            <li key={key}><TypeIcon type={type} recurring={recurring} /> {taskTypeLabel(type, language, recurring)} <b>{count}</b></li>
          ))}
        {Object.values(Difficulty).map(difficulty => ({ difficulty, count: steps.filter(step => step.difficulty === difficulty).length }))
          .filter(item => item.count).map(({ difficulty, count }, index) => (
            <li key={difficulty} data-first={index === 0 ? "" : undefined}>
              <LevelBars difficulty={difficulty} /> {difficultyLabel(difficulty, language)} <b>{count}</b>
            </li>
          ))}
      </ul>
    </section>
  );
}
