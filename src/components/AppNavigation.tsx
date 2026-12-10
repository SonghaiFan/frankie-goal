"use client";
import Link from "next/link";
import Image from "next/image";
import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { useStore } from "@/lib/store";
import { streak } from "@/lib/days";
import { localDate } from "@/lib/goal-data";
import { getCopy } from "@/lib/i18n";
import { useCoachRoute } from "@/lib/coach-route";
import { AiSettingsButton } from "./AiSettingsButton";
import { DataControls } from "./DataControls";

export function AppNavigation() {
  const { screen, mode, hasAny, hasScheduled, plan, coachHref } = useCoachRoute();
  const chatParam = useSearchParams().get("chat");
  const [mounted, setMounted] = useState(false);
  const reconcileToday = useStore((s) => s.reconcileToday);
  const language = useStore((s) => s.language);
  const days = useStore((s) => streak(s.tasks, localDate(new Date())));
  const c = getCopy(language);

  useEffect(() => { reconcileToday(); setMounted(true); }, [reconcileToday]);
  useEffect(() => {
    document.documentElement.lang = language === "en" ? "en" : "zh-CN";
  }, [language]);
  if (!mounted) return null;

  const onStage = mode === "stage";
  const isFreshComposer = screen === "welcome" || chatParam === "new";
  const showBack = onStage && screen !== "welcome";
  const hideBrand = onStage && isFreshComposer;
  const showStreak = days > 0 && !onStage;
  const backHref =
    screen === "today" || screen === "goals" || plan
      ? coachHref("float")
      : hasAny
        ? (hasScheduled ? "/?tab=today&view=chat" : "/?tab=goals&view=chat")
        : "/";

  return (
    <nav
      aria-label={c.nav.mainAria}
      className="app-masthead sticky top-0 z-30"
      data-stage={onStage ? "" : undefined}
      data-hero={hideBrand ? "" : undefined}
    >
      <div className="app-masthead-inner app-frame">
        <div className="app-masthead-brand">
          <span className="app-back-slot" data-open={showBack ? "" : undefined} aria-hidden={!showBack}>
            <span className="app-back-clip">
              <Link
                href={backHref}
                tabIndex={showBack ? undefined : -1}
                className="app-back"
              >
                <ChevronLeft size={16} aria-hidden /> {c.common.back}
              </Link>
              {!hideBrand && <span className="app-brand-sep" aria-hidden />}
            </span>
          </span>
          <Link
            href="/"
            aria-label={c.nav.homeAria}
            tabIndex={hideBrand ? -1 : undefined}
            aria-hidden={hideBrand || undefined}
            className="app-brand"
            data-hidden={hideBrand ? "" : undefined}
          >
            <Image className="brand-lockup" src="/brand-logo.svg" width={2571} height={720} alt="Frankie Goal" priority />
          </Link>
        </div>
        <div className="app-masthead-tools">
          {days > 0 && (
            <span className="app-streak-slot" data-open={showStreak ? "" : undefined} aria-hidden={!showStreak}>
              <span className="app-streak-clip">
                <span title={c.nav.streakTitle} className="app-streak">
                  {language === "en" ? <><b>{days}</b>d streak</> : <>连续 <b>{days}</b> 天</>}
                </span>
              </span>
            </span>
          )}
          {screen === "welcome" && <DataControls compact />}
          <AiSettingsButton />
        </div>
      </div>
    </nav>
  );
}
