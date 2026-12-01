"use client";
import Link from "next/link";
import { useEffect } from "react";
import { useStore } from "@/lib/store";
import { usePathname } from "next/navigation";
import { PaddleMark, useSlapCount } from "./Paddle";
import { DataControls } from "./DataControls";

const LINKS = [
  { href: "/", label: "目标" },
  { href: "/plan", label: "今天" },
];

export function AppNavigation() {
  const path = usePathname();
  const slaps = useSlapCount();
  const reconcileToday = useStore((s) => s.reconcileToday);
  // Once a day: expire missed habit runs, slip overdue sessions, ripple what they block.
  useEffect(() => reconcileToday(), [reconcileToday]);
  return (
    <nav aria-label="主导航" className="sticky top-0 z-30 bg-paper/85 backdrop-blur">
      <div className="mx-auto max-w-6xl px-5 md:px-8 h-16 flex items-center gap-6">
        <Link href="/" aria-label="Frankie Goal" title="拖延？拍一下。" className="paddle-wiggle flex items-center gap-2">
          <PaddleMark size={36} />
          <span className="hidden sm:block text-base font-extrabold tracking-tight">Frankie Goal</span>
        </Link>
        <div className="flex items-center gap-1 text-sm">
          {LINKS.map((l) => {
            const active = path === l.href;
            return (
              <Link key={l.href} href={l.href} aria-current={active ? "page" : undefined}
                className={`px-3 py-2 rounded-lg transition-colors ${active ? "font-bold text-ink" : "text-muted-foreground hover:text-ink"}`}>
                {l.label}
              </Link>
            );
          })}
        </div>
        <div className="ml-auto flex items-center gap-1">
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
