"use client";

import { CheckCircle2, Loader2, CreditCard, ArrowUpRight, Sparkles } from "lucide-react";

import type { BillingQuote } from "@/lib/billing/types";

interface BillingStatementProps {
  quote: BillingQuote;
  phoneNumber: string;
  isPaying: boolean;
  setPhoneNumber: (value: string) => void;
  formatPhoneDisplay: (digits: string) => string;
  handlePayment: () => void;
}

export function BillingStatement({
  quote,
  phoneNumber,
  isPaying,
  setPhoneNumber,
  formatPhoneDisplay,
  handlePayment,
}: BillingStatementProps) {
  const amountDue = quote.amount;
  const kes = (value: number) => `KES ${value.toLocaleString()}`;

  return (
    <div className="w-full">
      <div className="bg-[#FFFFFF] border border-[#DCE2EA] rounded-[12px] overflow-hidden">
        <div
          className={`h-1.5 w-full ${amountDue > 0 ? "bg-[#F68220]" : "bg-[#0A6A90]"}`}
        />

        <div className="p-6 sm:p-8 border-b border-[#DCE2EA] flex items-start justify-between gap-4">
          <div>
            <p className="m-0 text-[11px] font-semibold tracking-[0.14em] text-[#0A6A90] uppercase">
              CURRENT STATEMENT
            </p>
            <h2 className="m-0 mt-1 text-xl font-bold text-[#0D2842]">
              Balance &amp; Settlement
            </h2>
          </div>

          {amountDue > 0 ? (
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#B4500A] bg-[#FFF4EB] border border-[#F68220]/35 px-3 py-1 rounded-md">
              <span className="w-2 h-2 rounded-full bg-[#F68220]" />
              Payment Due
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0A6A90] bg-[#E8EEF4] border border-[#0A6A90]/25 px-3 py-1 rounded-md">
              <CheckCircle2 className="w-3.5 h-3.5" />
              Settled
            </span>
          )}
        </div>

        <div className="p-6 sm:p-8 space-y-6">
          <div className="rounded-xl bg-[#F8FAFC] border border-[#DCE2EA] p-5 space-y-4">
            <div className="flex items-center justify-between text-sm">
              <span className="text-[#4A5B70]">Visitors checked in this cycle</span>
              <span className="font-bold text-[#0D2842]">{quote.visitorCount}</span>
            </div>
            {quote.includedVisitors > 0 && (
              <div className="flex items-center justify-between text-sm">
                <span className="text-[#4A5B70]">Included in {quote.planName}</span>
                <span className="font-semibold text-[#0D2842]">
                  {quote.includedVisitors.toLocaleString()}
                </span>
              </div>
            )}
            {quote.basePrice > 0 && (
              <div className="flex items-center justify-between text-sm">
                <span className="text-[#4A5B70]">{quote.planName} monthly price</span>
                <span className="font-semibold text-[#0D2842]">{kes(quote.basePrice)}</span>
              </div>
            )}
            {quote.arrears > 0 && (
              <div className="flex items-center justify-between text-sm">
                <span className="text-[#4A5B70]">Owed from a reversed payment</span>
                <span className="font-semibold text-[#0D2842]">{kes(quote.arrears)}</span>
              </div>
            )}
            <div className="flex items-center justify-between text-sm">
              <span className="text-[#4A5B70]">Metered unit rate</span>
              <span className="font-semibold text-[#0D2842]">{kes(quote.unitRate)} / visitor</span>
            </div>
            <div className="pt-3.5 border-t border-dashed border-[#C3CCD8] flex items-baseline justify-between">
              <div>
                <p className="m-0 text-xs font-semibold uppercase tracking-[0.12em] text-[#0A6A90]">
                  Total Payable
                </p>
                <p className="m-0 text-[12px] text-[#4A5B70] mt-0.5">
                  {quote.basePrice > 0 ? `${kes(quote.basePrice)} + ` : ""}
                  {quote.extraVisitors} &times; {kes(quote.unitRate)}
                  {quote.arrears > 0 ? ` + ${kes(quote.arrears)}` : ""}
                </p>
              </div>
              <span
                className={`text-3xl font-bold tracking-tight ${
                  amountDue > 0 ? "text-[#0D2842]" : "text-[#0A6A90]"
                }`}
              >
                KES {amountDue.toLocaleString()}
              </span>
            </div>
          </div>

          {amountDue > 0 ? (
            <div className="space-y-4">
              <div className="space-y-2">
                <label
                  htmlFor="billing-mpesa-phone"
                  className="text-[14px] font-medium text-[#0D2842]"
                >
                  M-Pesa mobile number <span className="text-[#B4500A]">*</span>
                </label>
                <div className="flex h-[48px] rounded-lg border border-[#C3CCD8] overflow-hidden bg-white focus-within:border-[#0A6A90]">
                  <span className="flex items-center px-[14px] bg-[#F1F4F8] border-r border-[#C3CCD8] text-[15px] font-semibold text-[#0D2842]">
                    +254
                  </span>
                  <input
                    id="billing-mpesa-phone"
                    type="tel"
                    placeholder="712 345 678"
                    value={formatPhoneDisplay(phoneNumber)}
                    onChange={(e) =>
                      setPhoneNumber(e.target.value.replace(/\D/g, "").slice(0, 9))
                    }
                    className="flex-1 min-w-0 border-0 px-[14px] text-[15px] font-medium text-[#0D2842] bg-transparent placeholder:text-[#0D2842]/45 focus:outline-none"
                  />
                </div>
                <p className="m-0 text-[13px] leading-relaxed text-[#4A5B70]">
                  An STK push prompt will appear on this handset for{" "}
                  <strong className="text-[#0D2842]">
                    KES {amountDue.toLocaleString()}
                  </strong>
                  .
                </p>
              </div>

              <button
                type="button"
                onClick={handlePayment}
                disabled={isPaying || phoneNumber.length < 9}
                className={`w-full h-[52px] rounded-lg text-[15px] font-semibold flex items-center justify-center gap-2.5 transition-colors ${
                  phoneNumber.length >= 9 && !isPaying
                    ? "bg-[#0D2842] hover:bg-[#0A7BA7] text-white border-b-4 border-b-[#F68220] cursor-pointer"
                    : "bg-[#E8EEF4] text-[#4A5B70] border border-[#DCE2EA] cursor-not-allowed"
                }`}
              >
                {isPaying ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin text-[#F68220]" />
                    Sending M-Pesa prompt...
                  </>
                ) : (
                  <>
                    <CreditCard className="w-5 h-5 text-[#F68220]" />
                    Pay KES {amountDue.toLocaleString()} via M-Pesa
                    <ArrowUpRight className="w-4 h-4 text-[#F68220]" />
                  </>
                )}
              </button>
            </div>
          ) : (
            <div className="rounded-xl bg-[#F8FAFC] border border-[#DCE2EA] p-5 flex items-start gap-3.5">
              <div className="w-10 h-10 rounded-lg bg-[#E8EEF4] text-[#0A6A90] flex items-center justify-center shrink-0">
                <Sparkles className="w-5 h-5" />
              </div>
              <div>
                <p className="m-0 text-sm font-bold text-[#0D2842]">
                  Zero balance outstanding
                </p>
                <p className="m-0 mt-1 text-xs leading-relaxed text-[#4A5B70]">
                  {quote.isTrial
                    ? "You are on a free trial. Visitors checked in during the trial are not charged."
                    : "Nothing is due right now. Charges accrue automatically as new guests check in at the gate."}
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
