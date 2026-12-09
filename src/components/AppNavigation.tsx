"use client";
import Link from "next/link";
import Image from "next/image";
import { useEffect, useState } from "react";
import { ChevronLeft } from "lucide-react";
import { useStore } from "@/lib/store";
import { streak } from "@/lib/days";
import { localDate } from "@/lib/goal-data";
import { useCoachRoute } from "@/lib/coach-route";
import { AiSettingsButton } from "./AiSettingsButton";

export function AppNavigation() {
  const { screen, mode, hasAny } = useCoachRoute();
  const [mounted, setMounted] = useState(false);
  const reconcileToday = useStore((s) => s.reconcileToday);
  const days = useStore((s) => streak(s.tasks, localDate(new Date())));

  useEffect(() => { reconcileToday(); setMounted(true); }, [reconcileToday]);
  if (!mounted) return null;

  const onStage = mode === "stage";

  return (
    <nav aria-label="主导航" className="app-masthead sticky top-0 z-30" data-stage={onStage ? "" : undefined}>
      <div className="app-masthead-inner app-frame">
        <div className="app-masthead-brand">
          {onStage && screen !== "welcome" && (
            <Link href={hasAny ? "/?tab=goals" : "/"} className="app-back">
              <ChevronLeft size={16} aria-hidden /> 返回
            </Link>
          )}
          <Link href="/" aria-label="Frankie Goal，回到首页" className="app-brand">
            <Image className="brand-lockup" src="/brand-logo.svg" width={2571} height={720} alt="Frankie Goal" priority />
          </Link>
        </div>
        <div className="app-masthead-tools">
          <AiSettingsButton />
          {days > 0 && !onStage && (
            <span title="连续有进展的天数" className="app-streak">连续 <b>{days}</b> 天</span>
          )}
        </div>
      </div>
    </nav>
  );
}
