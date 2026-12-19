"use client";

import { useEffect, useState, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { Loader2, CheckCircle2, XCircle, RefreshCcw, ArrowRight, ShieldCheck } from "lucide-react";
import { supabase } from "@/lib/supabase";

function VerifyContent() {
  const searchParams = useSearchParams();
  const [status, setStatus] = useState<"loading" | "success" | "failed">("loading");
  const [message, setMessage] = useState("Checking your PayHero payment status...");

  const verifyPayment = async () => {
    setStatus("loading");
    setMessage("Checking your PayHero payment status...");

    const {
      data: { session },
    } = await supabase.auth.getSession();
    const token = session?.access_token || "";

    const reference =
      searchParams.get("reference") ||
      searchParams.get("CheckoutRequestID") ||
      searchParams.get("checkout_request_id");

    if (!reference) {
      setStatus("failed");
      setMessage(
        "Complete the M-Pesa prompt on your phone, then return to the dashboard. Your account unlocks automatically once payment is confirmed."
      );
      return;
    }

    try {
      const res = await fetch(
        `/api/payhero/status?reference=${encodeURIComponent(reference)}&nocache=${Date.now()}`,
        {
          cache: "no-store",
          headers: { Authorization: `Bearer ${token}` },
        }
      );
      const data = await res.json();

      if (res.ok && data.success && data.status === "paid") {
        setStatus("success");
        setMessage("Payment verified! Your account has been securely unlocked.");
      } else if (res.ok && data.success) {
        setStatus("failed");
        setMessage(
          `Payment is still ${data.status || "pending"}. Complete the M-Pesa prompt and try again.`
        );
      } else {
        setStatus("failed");
        setMessage(`Verification failed: ${data.error || "Please contact support."}`);
      }
    } catch (error) {
      setStatus("failed");
      setMessage("A network error occurred while verifying the payment.");
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => verifyPayment(), 0);
    return () => clearTimeout(timer);
  }, [searchParams]);

  const topBarColor =
    status === "success"
      ? "bg-[#0A6A90]"
      : status === "failed"
      ? "bg-[#B4500A]"
      : "bg-[#F68220]";

  const badgeLabel =
    status === "loading"
      ? "CHECKING STATUS"
      : status === "success"
      ? "PAYMENT CONFIRMED"
      : "VERIFICATION NOTICE";

  return (
    <div className="w-full max-w-md bg-[#FFFFFF] border border-[#DCE2EA] rounded-[12px] overflow-hidden shadow-2xl text-center">
      <div className={`h-1.5 w-full ${topBarColor}`} />

      <div className="bg-[#0D2842] px-6 py-4 border-b border-white/10 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <span className="px-2 py-0.5 rounded border border-white/25 bg-white/10 text-[10px] font-semibold tracking-[0.14em] text-[#F68220] uppercase">
            MATTEH VMS
          </span>
          <span className="text-[11px] font-semibold tracking-[0.12em] text-[#B8C4D2] uppercase">
            {badgeLabel}
          </span>
        </div>
        <ShieldCheck className="w-4 h-4 text-[#F68220]" />
      </div>

      <div className="p-7 sm:p-8">
        <div className="mx-auto mb-5 w-16 h-16 rounded-xl bg-[#F8FAFC] border border-[#DCE2EA] flex items-center justify-center">
          {status === "loading" && (
            <Loader2 className="w-9 h-9 text-[#F68220] animate-spin" />
          )}
          {status === "success" && (
            <CheckCircle2 className="w-9 h-9 text-[#0A6A90]" />
          )}
          {status === "failed" && (
            <XCircle className="w-9 h-9 text-[#B4500A]" />
          )}
        </div>

        <h1 className="m-0 text-2xl font-bold tracking-[-0.01em] text-[#0D2842]">
          {status === "loading"
            ? "Verifying Payment..."
            : status === "success"
            ? "Payment Successful"
            : "Verification Pending"}
        </h1>

        <p className="m-0 mt-2.5 text-sm leading-relaxed text-[#4A5B70]">
          {message}
        </p>

        {status === "success" && (
          <div className="mt-7">
            <button
              type="button"
              onClick={() => {
                window.location.href = "/dashboard/company-admin";
              }}
              className="w-full h-[50px] rounded-lg bg-[#0D2842] hover:bg-[#0A7BA7] text-white text-[15px] font-semibold border-b-4 border-b-[#F68220] flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              Continue to Dashboard <ArrowRight className="w-4 h-4 text-[#F68220]" />
            </button>
          </div>
        )}

        {status === "failed" && (
          <div className="space-y-3 mt-7">
            <button
              type="button"
              onClick={verifyPayment}
              className="w-full h-[50px] rounded-lg bg-[#0D2842] hover:bg-[#0A7BA7] text-white text-[15px] font-semibold border-b-4 border-b-[#F68220] flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <RefreshCcw className="w-4 h-4 text-[#F68220]" /> Try Verifying Again
            </button>

            <button
              type="button"
              onClick={() => {
                window.location.href = "/dashboard/company-admin";
              }}
              className="w-full h-[46px] rounded-lg border border-[#0D2842] bg-[#FFFFFF] hover:bg-[#F5F7FA] text-[#0D2842] text-sm font-semibold flex items-center justify-center transition-colors cursor-pointer"
            >
              Return to Dashboard
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

export default function PaymentSuccessPage() {
  return (
    <div className="relative min-h-screen bg-[#0D2842] flex items-center justify-center p-4 overflow-hidden">
      <div
        className="pointer-events-none absolute right-0 bottom-0 w-0 h-0 border-solid border-transparent border-[#0A7BA7]/40"
        style={{ borderWidth: "0 0 140px 140px" }}
        aria-hidden="true"
      />

      <div className="relative z-10 w-full flex justify-center">
        <Suspense
          fallback={
            <div className="max-w-md w-full bg-[#FFFFFF] border border-[#DCE2EA] rounded-[12px] shadow-2xl p-10 text-center">
              <Loader2 className="w-10 h-10 animate-spin text-[#F68220] mx-auto" />
            </div>
          }
        >
          <VerifyContent />
        </Suspense>
      </div>
    </div>
  );
}