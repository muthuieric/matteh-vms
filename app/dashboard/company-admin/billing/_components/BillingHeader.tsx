"use client";

import {
  ShieldCheck,
  Users,
  Calendar,
  Wallet,
} from "lucide-react";

import type { BillingQuote } from "@/lib/billing/types";

interface BillingHeaderProps {
  loading: boolean;
  quote: BillingQuote | null;
  totalPaid: number;
  formatDate: (date: Date | string) => string;
}

export function BillingHeader({
  loading,
  quote,
  totalPaid,
  formatDate,
}: BillingHeaderProps) {
  return (
    <header className="relative bg-[#0D2842] text-white border-b border-white/10 overflow-hidden">
      <div
        className="pointer-events-none absolute right-0 bottom-0 w-0 h-0 border-solid border-transparent border-[#0A7BA7]/40"
        style={{ borderWidth: "0 0 130px 130px" }}
        aria-hidden="true"
      />

      <div className="relative z-10 max-w-7xl mx-auto px-6 sm:px-10 py-8 lg:py-10 space-y-8">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-5">
          <div className="flex flex-col gap-2.5">
            <div className="flex items-center gap-3">
              <span className="px-2.5 py-1 rounded border border-white/25 bg-white/10 text-[11px] font-semibold tracking-[0.14em] text-[#F68220] uppercase">
                MATTEH VMS
              </span>
              <span className="w-8 h-[3px] bg-[#F68220]" />
              <span className="text-xs tracking-[0.14em] text-[#B8C4D2] uppercase">
                Metered Usage &amp; Settlements
              </span>
            </div>
            <h1 className="m-0 text-2xl sm:text-3xl font-bold tracking-[-0.01em] text-white">
              Billing &amp; Wallet
            </h1>
            <p className="m-0 text-sm text-[#C9D3DF] max-w-xl">
              {quote
                ? `${quote.planName} plan: billed per visitor checked in at the gate, settled via M-Pesa STK Push.`
                : "Billed per visitor checked in at the gate, settled via M-Pesa STK Push."}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 self-start md:self-auto">
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#C9D3DF] bg-[#102A47] px-3.5 py-2.5 rounded-lg border border-[#0A7BA7]/40">
              <ShieldCheck className="w-4 h-4 text-[#F68220]" />
              Encrypted M-Pesa Gateway
            </div>
          </div>
        </div>

        {!loading && quote && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 pt-2">
            <div className="rounded-[12px] bg-[#102A47] border border-[#0A7BA7]/35 p-5 flex items-center justify-between">
              <div>
                <p className="m-0 text-[11px] font-semibold tracking-[0.14em] text-[#B8C4D2] uppercase">
                  Unbilled Check-Ins
                </p>
                <p className="m-0 mt-1.5 text-2xl font-bold text-white">
                  {quote.visitorCount.toLocaleString()} <span className="text-xs font-normal text-[#B8C4D2]">visitors</span>
                </p>
              </div>
              <div className="w-10 h-10 rounded-lg bg-[#0A6A90]/25 border border-white/10 flex items-center justify-center text-[#F68220]">
                <Users className="w-5 h-5" />
              </div>
            </div>

            <div className="rounded-[12px] bg-[#102A47] border border-[#0A7BA7]/35 p-5 flex items-center justify-between">
              <div>
                <p className="m-0 text-[11px] font-semibold tracking-[0.14em] text-[#B8C4D2] uppercase">
                  Current Cycle Start
                </p>
                <p className="m-0 mt-1.5 text-xl font-bold text-white">
                  {formatDate(quote.usageFrom)}
                </p>
              </div>
              <div className="w-10 h-10 rounded-lg bg-[#0A6A90]/25 border border-white/10 flex items-center justify-center text-[#0A7BA7]">
                <Calendar className="w-5 h-5 text-white" />
              </div>
            </div>

            <div className="rounded-[12px] bg-[#102A47] border border-[#0A7BA7]/35 p-5 flex items-center justify-between">
              <div>
                <p className="m-0 text-[11px] font-semibold tracking-[0.14em] text-[#B8C4D2] uppercase">
                  Total Settled to Date
                </p>
                <p className="m-0 mt-1.5 text-2xl font-bold text-white">
                  KES {totalPaid.toLocaleString()}
                </p>
              </div>
              <div className="w-10 h-10 rounded-lg bg-[#0A6A90]/25 border border-white/10 flex items-center justify-center">
                <Wallet className="w-5 h-5 text-[#F68220]" />
              </div>
            </div>
          </div>
        )}
      </div>
    </header>
  );
}
