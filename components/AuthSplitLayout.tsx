"use client";

import { ReactNode } from "react";

export function AuthSplitLayout({ aside, children }: { aside: ReactNode; children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-[#0D2842] text-[#26384D]">
      <div className="flex-1 min-w-0 flex flex-col lg:flex-row">
        <aside className="relative w-full lg:w-[32%] min-w-0 bg-[#0D2842] text-white p-6 sm:p-8 lg:px-10 lg:py-8 flex flex-col justify-between gap-6 border-b-4 lg:border-b-0 lg:border-r-4 border-[#F68220] shrink-0">
          {aside}
        </aside>
        <main className="w-full lg:w-[68%] min-w-0 p-5 sm:p-8 lg:px-12 lg:py-8 bg-[#F5F7FA] text-[#26384D] flex items-start justify-center">
          <div className="w-full max-w-[520px] mx-auto flex flex-col gap-4">{children}</div>
        </main>
      </div>
    </div>
  );
}