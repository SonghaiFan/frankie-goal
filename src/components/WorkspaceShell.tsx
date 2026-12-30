"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, useEffect } from "react";
import { useStore } from "@/lib/store";
import { AppNavigation } from "./AppNavigation";
import { CoachWidget } from "./CoachWidget";
import { WorkspaceSync } from "./WorkspaceSync";

export function WorkspaceShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const language = useStore((s) => s.language);
  useEffect(() => {
    document.documentElement.lang = language === "en" ? "en" : "zh-CN";
  }, [language]);

  if (pathname === "/about") return children;

  return (
    <>
      <WorkspaceSync />
      <Suspense fallback={null}><AppNavigation /></Suspense>
      {children}
      <Suspense fallback={null}><CoachWidget /></Suspense>
      <footer className="app-footer app-frame">
        <Link href="/about" className="mr-3">{language === "en" ? "About" : "关于"}</Link>
        <a href="https://github.com/SonghaiFan">Made by Songhai Fan</a>
      </footer>
    </>
  );
}
