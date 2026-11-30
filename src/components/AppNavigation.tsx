"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { PaddleMark, useSlapCount } from "./Paddle";

const LINKS = [
  { href: "/", label: "目标与行动" },
  { href: "/plan", label: "时间规划" },
];

export function AppNavigation() {
  const path = usePathname();
  const slaps = useSlapCount();
  return (
    <nav aria-label="主导航" className="sticky top-0 z-30 border-b border-ink/10 bg-paper/90 backdrop-blur">
      <div className="mx-auto max-w-7xl px-5 py-3 flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
        <Link href="/" className="paddle-wiggle flex items-center gap-2.5">
          <PaddleMark size={40} />
          <span className="leading-tight">
            <span className="block text-lg font-extrabold tracking-tight">Frankie Goal</span>
            <span className="block text-[11px] font-medium text-muted-foreground">拖延？拍一下。</span>
          </span>
        </Link>
        <div className="flex items-center gap-1 text-sm">
          {LINKS.map((l) => {
            const active = path === l.href;
            return (
              <Link key={l.href} href={l.href} aria-current={active ? "page" : undefined}
                className={`relative px-3 py-2 rounded-lg ${active ? "font-bold text-ink" : "text-muted-foreground hover:text-ink"}`}>
                {l.label}
                {active && <span aria-hidden="true" className="absolute left-3 right-3 -bottom-[13px] h-[3px] rounded-full bg-paddle" />}
              </Link>
            );
          })}
          {slaps > 0 && (
            <span title="今天点过「先做 5 分钟」的次数" className="ml-2 rounded-full bg-paddle-soft px-2.5 py-1 text-xs font-bold text-paddle tabular-nums">
              今日 啪×{slaps}
            </span>
          )}
        </div>
      </div>
    </nav>
  );
}
