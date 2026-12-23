"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { RefreshCw } from "lucide-react";
import { ActionButton, actionButtonClass } from "@/components/ui/action-button";
import { StatusBadge } from "@/components/ui/list-tools";
import { LoadingState } from "@/components/ui/states";
import { useCompanyProfile } from "@/hooks/useCompanyProfile";
import type { PaymentStatus } from "@/lib/billing/types";
import { requestJson } from "@/lib/request-json";
import { userMessage } from "@/lib/user-message";
import { PAYMENT_STATUS } from "../billing/_components/payment-status";

const TITLES: Record<PaymentStatus, string> = {
  pending: "M-Pesa has not confirmed it yet",
  paid: "Payment received",
  failed: "The payment did not go through",
  cancelled: "The payment was cancelled",
  reversed: "The payment was reversed",
};

function PaymentResult() {
  const params = useSearchParams();
  const { refresh } = useCompanyProfile();
  const reference =
    params.get("reference") || params.get("CheckoutRequestID") || params.get("checkout_request_id");
  const [checking, setChecking] = useState(true);
  const [status, setStatus] = useState<PaymentStatus | null>(null);
  const [error, setError] = useState<string | null>(null);

  const check = useCallback(async () => {
    if (!reference) {
      setChecking(false);
      return;
    }
    setChecking(true);
    try {
      const result = await requestJson<{ status: PaymentStatus }>(
        `/api/payhero/status?reference=${encodeURIComponent(reference)}`,
        "The payment could not be checked.",
      );
      setStatus(result.status);
      setError(null);
      // Also clears the lock screen.
      if (result.status === "paid") await refresh();
    } catch (reason) {
      setError(userMessage(reason, "The payment could not be checked."));
    } finally {
      setChecking(false);
    }
  }, [reference, refresh]);

  useEffect(() => {
    const timer = setTimeout(() => void check(), 0);
    return () => clearTimeout(timer);
  }, [check]);

  if (checking && !status && !error) return <LoadingState label="Checking your payment..." />;

  const known = !error && status ? PAYMENT_STATUS[status] : null;
  return (
    <div className="space-y-4 p-6 text-center sm:p-8" aria-live="polite">
      {known && <StatusBadge tone={known.tone}>{known.label}</StatusBadge>}
      <h1 className="m-0 text-2xl font-bold text-[#0D2842]">
        {error
          ? "We could not check your payment"
          : status
            ? TITLES[status]
            : "Find your payment in Billing"}
      </h1>
      <p className="m-0 text-sm leading-relaxed text-[#4A5B70]">
        {error
          ? `${error} Do not pay again before you have checked it here or in Billing.`
          : status === "paid"
            ? "Thank you. The receipt is in your payment history."
            : (known?.next ??
              "This page was opened without a payment reference. The payment history shows every payment and its status.")}
      </p>
      <div className="flex flex-col gap-3 pt-2">
        {reference && (error || status === "pending") && (
          <ActionButton
            size="lg"
            onClick={() => void check()}
            busy={checking}
            busyLabel="Checking..."
          >
            <RefreshCw aria-hidden="true" /> Check again
          </ActionButton>
        )}
        {status === "paid" && (
          <Link href="/dashboard/company-admin" className={actionButtonClass("primary", "lg")}>
            Go to the dashboard
          </Link>
        )}
        <Link
          href="/dashboard/company-admin/billing"
          className={actionButtonClass("secondary", "lg")}
        >
          Open billing
        </Link>
      </div>
    </div>
  );
}

export default function PaymentResultPage() {
  return (
    <section className="mx-auto w-full max-w-md overflow-hidden rounded-[12px] border border-[#DCE2EA] border-t-4 border-t-[#F68220] bg-white">
      <Suspense fallback={<LoadingState label="Checking your payment..." />}>
        <PaymentResult />
      </Suspense>
    </section>
  );
}
