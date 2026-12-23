"use client";

import Link from "next/link";
import { CheckCircle2 } from "lucide-react";
import { PassQr } from "@/components/PassQr";
import { passPath } from "@/lib/visitors/pass-link";
import type { GatePass } from "../_hooks/useGateCheckIn";

export function GateSubmitted({ pass }: { pass: GatePass }) {
  return (
    <div className="max-w-md w-full rounded-[16px] border border-white/15 border-t-4 border-t-[#0A7BA7] bg-[#FFFFFF] text-[#26384D] text-center p-8 z-10">
      <div className="w-16 h-16 rounded-2xl bg-[#E6F4F9] border border-[#0A7BA7]/30 flex items-center justify-center mx-auto mb-5">
        <CheckCircle2 className="w-9 h-9 text-[#0A6A90]" />
      </div>
      <p className="m-0 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#0A6A90]">
        AWAITING GATE APPROVAL
      </p>
      <h1 className="m-0 mt-1 text-2xl font-bold text-[#0D2842] tracking-tight">
        Registration Sent!
      </h1>
      <p className="m-0 mt-2 text-sm text-[#4A5B70] font-medium leading-relaxed">
        Your details have been securely transmitted.{" "}
        <strong className="text-[#0D2842]">
          Show this QR code to the security guard. Keep the visit code to check out.
        </strong>
      </p>
      <div className="mt-6">
        <PassQr token={pass.token} />
      </div>
      <div className="mt-5 rounded-xl bg-[#0D2842] text-white p-5 border-b-4 border-b-[#F68220]">
        <p className="m-0 text-[10px] font-semibold text-[#F68220] uppercase tracking-[0.14em] mb-1.5">
          Visit code
        </p>
        <p className="m-0 text-3xl font-mono font-bold tracking-[0.3em] text-white">{pass.code}</p>
      </div>
      <Link
        href={passPath(pass.token)}
        className="mt-5 inline-block text-sm font-semibold text-[#0A6A90] hover:text-[#0A7BA7]"
      >
        Open my visitor pass
      </Link>
    </div>
  );
}
