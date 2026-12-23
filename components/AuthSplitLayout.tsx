"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { BRAND_NAME } from "@/lib/brand";

export function AuthSplitLayout({ aside, children }: { aside: ReactNode; children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-[#0D2842] text-[#26384D]">
      <div className="flex-1 min-w-0 flex flex-col lg:flex-row">
        {/* On a phone the form comes first, so only the name is shown above it. */}
        <header
          data-surface="dark"
          className="border-b-4 border-[#F68220] bg-[#0D2842] px-5 py-2 text-white lg:hidden"
        >
          <Link
            href="/"
            className="inline-flex min-h-11 items-center gap-2.5 text-base font-bold text-white no-underline"
          >
            <span
              aria-hidden="true"
              className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#F68220] text-sm font-black text-[#0D2842]"
            >
              M
            </span>
            {BRAND_NAME}
          </Link>
        </header>
        <aside
          data-surface="dark"
          className="relative hidden w-[32%] min-w-0 shrink-0 flex-col justify-between gap-6 border-r-4 border-[#F68220] bg-[#0D2842] px-10 py-8 text-white lg:flex"
        >
          {aside}
        </aside>
        <main className="w-full lg:w-[68%] min-w-0 flex-1 lg:flex-none p-4 sm:p-8 lg:px-12 lg:py-8 bg-[#F5F7FA] text-[#26384D] flex items-start justify-center">
          <div className="w-full max-w-[520px] mx-auto flex flex-col gap-4">{children}</div>
        </main>
      </div>
    </div>
  );
}
