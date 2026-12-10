"use client";

import { AlertOctagon } from "lucide-react";

export function GateAccessDenied() {
  return (
    <div className="max-w-md w-full rounded-[16px] border border-white/15 border-t-4 border-t-[#F68220] bg-[#102A47] text-white p-8 text-center z-10">
      <div className="w-14 h-14 rounded-full bg-[#FFF4EB]/10 border border-[#F68220]/40 flex items-center justify-center mx-auto mb-4">
        <AlertOctagon className="w-7 h-7 text-[#F68220]" />
      </div>
      <p className="m-0 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#F68220]">
        CHECK-IN OFFLINE
      </p>
      <h1 className="m-0 mt-1 text-2xl font-bold text-white">Check-in Unavailable</h1>
      <p className="m-0 mt-2 text-sm text-[#C9D3DF] leading-relaxed">
        This building&apos;s self-registration system is currently offline or suspended. Please
        speak directly to the security guard at the gate.
      </p>
    </div>
  );
}
