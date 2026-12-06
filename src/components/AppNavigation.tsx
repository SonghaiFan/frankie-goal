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
    <nav aria-label="主导航" className="app-masthead sticky top-0 z-30">
      <div className="app-masthead-inner app-frame">
        <div className="app-masthead-brand">
          <Link href="/" aria-label="Frankie Goal" title="拖延？拍一下。" className="app-brand paddle-wiggle">
            <PaddleMark size={34} />
            <span className="app-brand-name">Frankie Goal</span>
          </Link>
          <a href="https://github.com/SonghaiFan" className="app-byline">Made by Songhai Fan</a>
        </div>
        <div className="app-masthead-links">
          {LINKS.map((l) => {
            const active = path === l.href;
            return (
              <Link key={l.href} href={l.href} aria-current={active ? "page" : undefined} className="app-tab">
                {l.label}
              </Link>
            );
          })}
        </div>
        <div className="app-masthead-tools">
          {days > 0 && (
            <span title="连续有进展的天数" className="app-streak">连续 <b>{days}</b> 天</span>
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
