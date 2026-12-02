"use client";
import { useCallback, useEffect, useRef, useState } from "react";

/**
 * The paddle is Frankie Goal's small, slightly dark joke: it swats procrastination,
 * stamps finished work and hangs itself up when you stop for the day.
 * It never blocks a flow and never shames — every beat is a one-line quip.
 */

export type SlapKind = "swat" | "stamp" | "hang";

const COUNT_KEY = "frankie-goal:slaps";
const today = () => new Date().toISOString().slice(0, 10);

export const SWAT_QUIPS = ["啪！醒了。", "啪！拖延 −1。", "啪！先动 25 分钟再说。", "啪！借口已没收。", "啪！好，开工。"];
export const STAMP_QUIPS = ["这一板子，免了。", "做完了。板子表示失业。", "G♥AL：今天的这一件。"];
export const HANG_QUIPS = ["板子先挂起来，明天见。", "今天到这里。进度不清零，板子也不记仇。"];

export function pick(list: string[]) {
  return list[Math.floor(Math.random() * list.length)];
}

export function readSlapCount(): number {
  try {
    const raw = JSON.parse(localStorage.getItem(COUNT_KEY) || "null");
    return raw && raw.date === today() ? Number(raw.count) || 0 : 0;
  } catch {
    return 0;
  }
}

function bumpSlapCount() {
  try {
    const next = readSlapCount() + 1;
    localStorage.setItem(COUNT_KEY, JSON.stringify({ date: today(), count: next }));
    window.dispatchEvent(new CustomEvent("frankie:slap", { detail: next }));
  } catch {
    /* storage unavailable: the joke still plays */
  }
}

/** Today's swat count, kept in sync across components. */
export function useSlapCount() {
  const [count, setCount] = useState(0);
  useEffect(() => {
    setCount(readSlapCount());
    const on = (e: Event) => setCount((e as CustomEvent<number>).detail);
    window.addEventListener("frankie:slap", on);
    return () => window.removeEventListener("frankie:slap", on);
  }, []);
  return count;
}

/** Mark image. `dark` swaps to the white-strap variant. */
export function PaddleMark({ size = 40, className = "", dark = false, alt = "" }: { size?: number; className?: string; dark?: boolean; alt?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={dark ? "/frankie-goal-symbol-dark.svg" : "/frankie-goal-symbol.svg"} width={size} height={size} alt={alt} aria-hidden={alt ? undefined : true} className={className} draggable={false} />
  );
}

/**
 * Overlay for a `relative` container. Call `play(kind)` to run one beat;
 * returns the quip so callers can also announce it elsewhere.
 */
export function usePaddle() {
  const [beat, setBeat] = useState<{ kind: SlapKind; quip: string; key: number } | null>(null);
  const timer = useRef<number>();
  const play = useCallback((kind: SlapKind, quip?: string) => {
    const text = quip ?? pick(kind === "swat" ? SWAT_QUIPS : kind === "stamp" ? STAMP_QUIPS : HANG_QUIPS);
    if (kind === "swat") bumpSlapCount();
    setBeat({ kind, quip: text, key: Date.now() });
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setBeat(null), kind === "hang" ? 2600 : 1700);
    return text;
  }, []);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const overlay = beat ? (
    <div key={beat.key} className="pointer-events-none absolute inset-0 z-10" aria-hidden="true">
      {beat.kind === "swat" && (
        <>
          <PaddleMark size={150} className="paddle-swat absolute right-4 top-6" />
          <span className="slap-burst absolute right-40 top-14 rounded-full bg-paddle px-4 py-1 text-2xl font-black italic text-white shadow-lg">啪！</span>
        </>
      )}
      {beat.kind === "stamp" && (
        <span className="stamp-in absolute right-6 top-6 rounded-lg border-[3px] border-paddle px-3 py-1 text-xl font-black tracking-wide text-paddle bg-white/80">
          G♥AL ✓
        </span>
      )}
      {beat.kind === "hang" && <PaddleMark size={110} className="paddle-hang absolute right-6 top-0" />}
    </div>
  ) : null;

  return { play, overlay, quip: beat?.quip ?? null, active: Boolean(beat) };
}
