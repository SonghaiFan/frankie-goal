"use client";

import Image from "next/image";
import Link from "next/link";
import Script from "next/script";
import { createElement } from "react";
import { ChevronLeft } from "lucide-react";
import { useStore } from "@/lib/store";

export default function AboutPage() {
  const en = useStore((s) => s.language) === "en";
  return (
    <main className="mx-auto w-full max-w-xl px-6 py-10 sm:py-16">
      <Link href="/" className="inline-flex items-center gap-1 text-sm hover:underline">
        <ChevronLeft size={16} aria-hidden /> {en ? "Back to Goal" : "返回 Goal"}
      </Link>
      <Image src="/brand-logo.svg" width={180} height={50} alt="Frankie Goal" className="mt-16" />
      <h1 className="mt-8 text-2xl font-bold">{en ? "About Frankie Goal" : "关于 Frankie Goal"}</h1>
      <p className="mt-3 leading-7">
        {en ? "Break a goal into small steps, make time for them, and decide what to do today."
          : "把目标拆成小步骤，为每一步安排时间，选出今天要做的事。"}
      </p>
      <a className="mt-5 inline-block text-sm hover:underline" href="https://github.com/SonghaiFan">Made by Songhai Fan</a>
      <section className="mt-12 border-t pt-6">
        <h2 className="text-lg font-semibold">{en ? "More from Frankie" : "更多 Frankie 产品"}</h2>
        {createElement("frankie-series")}
        <Script src="/frankie-series.js" type="module" />
      </section>
    </main>
  );
}
