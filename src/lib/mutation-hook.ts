import { create } from "zustand";

export interface WorkspaceMutationEffect {
  id: string;
  at: number;
  op: "create" | "update";
  entity: "plan" | "chapter" | "step" | "task";
  planId?: string;
  phaseId?: string;
  stepId?: string;
  taskId?: string;
  /** Optional YYYY-MM-DD date (for task mutations). */
  date?: string;
}

export interface MutationRevealTarget {
  id: string;
  planId?: string;
  phaseId?: string;
  stepId?: string;
  taskId?: string;
}

/**
 * Pure router resolver for a create/update mutation:
 * always returns a half-length coach URL (`view=chat`) pointed at the affected screen.
 */
export function resolveMutationHref(effect: WorkspaceMutationEffect, today: string): string | null {
  if (effect.entity === "task") {
    if (!effect.date || effect.date === today) {
      return "/?tab=today&view=chat";
    }
    if (effect.planId) {
      return `/?goal=${encodeURIComponent(effect.planId)}&view=chat`;
    }
    return "/?tab=today&view=chat";
  }
  if (effect.planId) {
    return `/?goal=${encodeURIComponent(effect.planId)}&view=chat`;
  }
  return null;
}

interface MutationRevealState {
  /** IDs already processed or seen on cold boot, so SSE + HTTP never double-fire. */
  seenIds: Record<string, true>;
  /** Active target consumed by Goal / ChapterPath / DayList to unfold & highlight. */
  reveal: MutationRevealTarget | null;
  markSeen: (id: string) => void;
  trigger: (effect: WorkspaceMutationEffect) => boolean;
  clearReveal: (id?: string) => void;
}

export const useMutationReveal = create<MutationRevealState>((set, get) => ({
  seenIds: {},
  reveal: null,
  markSeen: (id) => {
    if (!id || get().seenIds[id]) return;
    set((s) => ({ seenIds: { ...s.seenIds, [id]: true } }));
  },
  trigger: (effect) => {
    if (!effect?.id || get().seenIds[effect.id]) return false;
    set((s) => ({
      seenIds: { ...s.seenIds, [effect.id]: true },
      reveal: {
        id: effect.id,
        planId: effect.planId,
        phaseId: effect.phaseId,
        stepId: effect.stepId,
        taskId: effect.taskId,
      },
    }));
    return true;
  },
  clearReveal: (id) => {
    const current = get().reveal;
    if (!current) return;
    if (id && current.id !== id) return;
    set({ reveal: null });
  },
}));
