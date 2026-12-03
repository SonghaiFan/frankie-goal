import type { Metadata } from "next";
import { Toaster } from "sonner";
import "./globals.css";
import { Suspense } from "react";
import { GoalCoach } from "@/components/GoalCoach";



export const metadata: Metadata = {
  title: "Frankie Goal",
  manifest: "/site.webmanifest",
  icons: { icon: "/favicon.svg", apple: "/apple-touch-icon.png" },
  description: "Break goals into actions and make time for them.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="zh-CN">
      <body>
        <GoalCoach />
        <Suspense fallback={null}>{children}</Suspense><Toaster richColors /><footer style={{ textAlign: "center", padding: 12, color: "#667085" }}><a href="https://github.com/SonghaiFan" style={{ fontSize: 13, letterSpacing: "normal", textTransform: "none", whiteSpace: "nowrap", padding: "4px", color: "inherit" }}>songhai fan/范松海</a></footer>
      </body>
    </html>
  );
}
