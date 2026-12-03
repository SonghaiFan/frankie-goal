"use client";
import Link from "next/link";
import { useEffect } from "react";
import { useStore } from "@/lib/store";
import { usePathname } from "next/navigation";
import { PaddleMark, useSlapCount } from "./Paddle";
import { DataControls } from "./DataControls";
import { streak } from "@/lib/days";
import { localDate } from "@/lib/goal-data";

const LINKS = [
  { href: "/", label: "目标" },
  { href: "/plan", label: "计划" },
];

export function AppNavigation() {
  const path = usePathname();
  const slaps = useSlapCount();
  const reconcileToday = useStore((s) => s.reconcileToday);
  const days = useStore((s) => streak(s.tasks, localDate(new Date())));
  // Once a day: leftovers move to today, missed habit runs are skipped, legacy goals get chapters.
  useEffect(() => reconcileToday(), [reconcileToday]);
  return (
    <nav aria-label="主导航" className="sticky top-0 z-30 bg-paper/85 backdrop-blur">
      <div className="mx-auto max-w-6xl px-2 sm:px-5 md:px-8 min-h-14 sm:min-h-16 flex flex-wrap items-center gap-x-1 sm:gap-x-6 gap-y-1 py-1">
        <div className="flex items-center gap-1.5 sm:gap-2">
          <Link href="/" aria-label="Frankie Goal" title="拖延？拍一下。" className="paddle-wiggle flex items-center gap-2">
            <PaddleMark size={36} />
            <span className="hidden sm:block text-base font-extrabold tracking-tight">Frankie Goal</span>
          </Link>
          <a href="https://github.com/SonghaiFan" className="border-l border-ink/20 pl-1.5 text-xs text-muted-foreground hover:text-ink sm:pl-2">Made by Songhai Fan</a>
        </div>
        <div className="flex items-center gap-1 text-sm">
          {LINKS.map((l) => {
            const active = path === l.href;
            return (
              <Link key={l.href} href={l.href} aria-current={active ? "page" : undefined}
                className={`px-2 sm:px-3 py-2 rounded-lg transition-colors ${active ? "font-bold text-ink" : "text-muted-foreground hover:text-ink"}`}>
                {l.label}
              </Link>
            );
          })}
        </div>
        <div className="ml-auto flex max-w-full flex-wrap justify-end items-center gap-1">
          {days > 0 && (
            <span title="连续有进展的天数" className="mr-2 text-xs font-bold text-ink tabular-nums">连续 {days} 天</span>
          )}
          {slaps > 0 && (
            <span title="今天开工的次数" className="mr-1 text-xs font-black italic text-paddle tabular-nums">
              啪×{slaps}
            </span>
          )}
          <DataControls />
        </div>
      </div>
    </nav>
  );
}
