"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { coachSay } from "@/lib/coach-feedback";
import { coachRemark } from "@/lib/coach-remark";
import { getCopy } from "@/lib/i18n";
import { useStore } from "@/lib/store";

export function PaddleMark({ size = 40, className = "" }: { size?: number; className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src="/frankie-goal-symbol.svg" width={size} height={size} alt="" aria-hidden className={className} draggable={false} />
  );
}

/** Stamp overlay for a `relative` container; the coach delivers the accompanying line. */
export function usePaddle() {
  const [beat, setBeat] = useState<number | null>(null);
  const timer = useRef<number>();
  const play = useCallback((_kind: "stamp", quip?: string, about?: { planId: string; done: string }) => {
    const quips = getCopy(useStore.getState().language).paddle.stampQuips;
    const text = quip ?? quips[Math.floor(Math.random() * quips.length)];
    setBeat(Date.now());
    if (about) coachRemark(about.planId, `${about.done}${text}`);
    else coachSay(text);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setBeat(null), 1700);
  }, []);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const overlay = beat ? (
    <div key={beat} className="pointer-events-none absolute inset-0 z-10" aria-hidden="true">
      <span className="stamp-in absolute right-6 top-6 rounded-lg border-[3px] border-paddle bg-white/80 px-3 py-1 text-xl font-black tracking-wide text-paddle">
        G♥AL ✓
      </span>
    </div>
  ) : null;

  return { play, overlay };
}
