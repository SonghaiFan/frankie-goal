"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { CalendarDays, ChevronDown } from "lucide-react";
import { NextAction } from "@/components/NextAction";
import { AppNavigation } from "@/components/AppNavigation";
import { History } from "@/components/History";
import { GoalDay } from "@/components/ChapterPath";
import { useStore } from "@/lib/store";
import { currentChapter, inPlan } from "@/lib/days";

const WEEKDAYS = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];

/**
 * The plan: what is scheduled, day by day. Each goal's day = its one-off items for today plus the repeats due today.
 * Goals that were never sent here stay on the goal page as overviews.
 */
export default function TodayPage() {
  const plans = useStore((s) => s.plans), tasks = useStore((s) => s.tasks);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  // Only goals sent to the plan; the rest stay overviews on the goal page.
  const active = plans.filter((p) => inPlan(p, tasks));
  const now = new Date();
  return (
    <>
      <AppNavigation />
      <main className="plan-page app-frame app-grid">
        {!mounted ? null : (
          <>
            <header className="page-rail-head">
              <h1 className="workspace-eyebrow">今天</h1>
              <p className="page-date"><span className="tabular-nums">{now.getMonth() + 1}月{now.getDate()}日</span> <span className="page-weekday">{WEEKDAYS[now.getDay()]}</span></p>
            </header>
            <div className="plan-board" data-lists={active.length ? "" : undefined}>
              <div className="plan-focus">
                <NextAction />
              </div>
              {active.length > 0 && (
                <section aria-labelledby="plan-lists-title" className="plan-lists">
                  <h2 id="plan-lists-title" className="workspace-eyebrow">今天的清单</h2>
                  {active.map((plan) => {
                    const chapter = currentChapter(plan);
                    return (
                      <section key={plan.id} aria-label={plan.goal} className="plan-goal">
                        <header className="plan-goal-head">
                          <Link href={`/?goal=${plan.id}`} className="plan-goal-title">{plan.goal}</Link>
                          {chapter && <span className="text-sm text-muted-foreground">{chapter.title}</span>}
                        </header>
                        <GoalDay plan={plan} />
                      </section>
                    );
                  })}
                </section>
              )}
              <details className="plan-history group/cal">
                <summary className="plan-history-summary">
                  <CalendarDays size={16} aria-hidden /> 做过的
                  <ChevronDown size={14} aria-hidden className="ml-auto transition-transform group-open/cal:rotate-180" />
                </summary>
                <div className="mt-5">
                  <History />
                </div>
              </details>
            </div>
          </>
        )}
      </main>
    </>
  );
}
