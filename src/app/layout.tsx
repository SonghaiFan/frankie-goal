import type { Metadata } from "next";
import { Noto_Sans, Noto_Sans_SC } from "next/font/google";
import "./globals.css";
import { Suspense } from "react";
import { WorkspaceShell } from "@/components/WorkspaceShell";

const notoSans = Noto_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800", "900"],
  variable: "--font-noto-sans",
  display: "swap",
});

const notoSansSC = Noto_Sans_SC({
  weight: ["400", "500", "600", "700", "900"],
  variable: "--font-noto-sans-sc",
  display: "swap",
  preload: false,
});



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
    <html lang="zh-CN" className={`${notoSans.variable} ${notoSansSC.variable}`}>
      <body className="app-shell">
        <WorkspaceShell>
          <Suspense fallback={null}>{children}</Suspense>
        </WorkspaceShell>
      </body>
    </html>
  );
}
