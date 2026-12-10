"use client";

import { Loader2 } from "lucide-react";

export function GateLoadingState() {
  return (
    <div className="w-full max-w-md rounded-[16px] border border-white/15 bg-[#FFFFFF] p-10 text-center z-10">
      <Loader2 className="w-10 h-10 animate-spin text-[#0A6A90] mx-auto mb-3" />
      <p className="m-0 text-sm font-semibold text-[#0D2842]">Loading building rules...</p>
    </div>
  );
}
