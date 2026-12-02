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
  return (
    <>
      <AppNavigation />
      <main className="mx-auto max-w-3xl px-5 md:px-8 pt-6 pb-24 space-y-16">
        {!mounted ? null : (
          <>
            <NextAction />
            {active.length > 0 && (
              <div className="space-y-12">
                {active.map((plan) => {
                  const chapter = currentChapter(plan);
                  return (
                    <section key={plan.id} aria-label={plan.goal} className="space-y-4">
                      <header className="flex flex-wrap items-baseline gap-3">
                        <Link href={`/?goal=${plan.id}`} className="text-lg font-bold tracking-tight hover:text-paddle">{plan.goal}</Link>
                        {chapter && <span className="text-sm text-muted-foreground">{chapter.title}</span>}
                      </header>
                      <GoalDay plan={plan} />
                    </section>
                  );
                })}
              </div>
            )}
            <details className="group/cal">
              <summary className="flex cursor-pointer list-none items-center gap-2 text-sm font-semibold text-muted-foreground hover:text-ink">
                <CalendarDays size={16} /> 做过的
                <ChevronDown size={14} className="transition-transform group-open/cal:rotate-180" />
              </summary>
              <div className="mt-6">
                <History />
              </div>
            </details>
          </>
        )}
      </main>
    </>
  );
}
