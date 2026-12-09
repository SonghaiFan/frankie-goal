import { Flag, Repeat, Search, Wrench, Zap } from "lucide-react";
import { Difficulty, TaskType, type Language } from "../types";

const icons = { Research: Search, Preparation: Wrench, Action: Zap, Milestone: Flag };
const levels = { Easy: 1, Medium: 2, Hard: 3 };
const typeLabels: Record<Language, Record<TaskType, string>> = {
  zh: { Research: "研究", Action: "单次行动", Preparation: "准备", Milestone: "里程碑" },
  en: { Research: "Research", Action: "One-off action", Preparation: "Preparation", Milestone: "Milestone" },
};
const difficultyLabels = {
  zh: { Easy: "简单", Medium: "中等", Hard: "困难" },
  en: { Easy: "Easy", Medium: "Medium", Hard: "Hard" },
};

export const taskTypeLabel = (type: TaskType, language: Language, recurring = false) =>
  recurring ? (language === "en" ? "Recurring action" : "周期行动") : typeLabels[language][type];

export const difficultyLabel = (difficulty: Difficulty, language: Language) => difficultyLabels[language][difficulty];

export function TypeIcon({ type, recurring = false, size = 15 }: { type: TaskType; recurring?: boolean; size?: number }) {
  const Icon = recurring ? Repeat : (icons[type] ?? Zap);
  return <Icon size={size} strokeWidth={2.25} className={recurring ? "text-paddle" : undefined} aria-hidden />;
}

export function LevelBars({ difficulty }: { difficulty: Difficulty }) {
  return <span className="task-level" data-level={levels[difficulty] ?? 1} aria-hidden><i /><i /><i /></span>;
}

export function TaskMarks({ type, difficulty, language, recurring = false, shape = "inline" }: {
  type: TaskType; difficulty: Difficulty; language: Language; recurring?: boolean; shape?: "tile" | "inline";
}) {
  const label = `${taskTypeLabel(type, language, recurring)} · ${difficultyLabel(difficulty, language)}`;
  return (
    <span className="task-mark" data-shape={shape} role="img" aria-label={label} title={label}>
      <TypeIcon type={type} recurring={recurring} />
      <LevelBars difficulty={difficulty} />
    </span>
  );
}
