"use client";
import { Suspense, useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";

function PlanRedirect() {
  const router = useRouter();
  const goal = useSearchParams().get("goal");
  useEffect(() => {
    router.replace(goal ? `/?goal=${encodeURIComponent(goal)}` : "/");
  }, [goal, router]);
  return null;
}

export default function PlanPage() {
  return (
    <Suspense fallback={null}>
      <PlanRedirect />
    </Suspense>
  );
}
