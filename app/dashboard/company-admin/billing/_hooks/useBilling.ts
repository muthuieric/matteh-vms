"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { authedFetch } from "@/lib/client-api";
import { useToast } from "@/components/ui/toast";
import { copyTextToClipboard } from "@/lib/clipboard";
import { userMessage } from "@/lib/user-message";
import { useCompanyProfile } from "@/hooks/useCompanyProfile";
import { PAYMENT_STATUS } from "../_components/payment-status";
import type { BillingOverview, BillingQuote, PaymentStatus } from "@/lib/billing/types";

const POLL_INTERVAL_MS = 5_000;
const POLL_ATTEMPTS = 24; // two minutes, longer than an M-Pesa prompt lives

const keyName = (companyId: string) => `billing-payment-key:${companyId}`;

/** The same key is used until its payment ends, so a retry never sends a second prompt. */
function currentKey(companyId: string): string {
  const existing = sessionStorage.getItem(keyName(companyId));
  if (existing) return existing;
  const key = crypto.randomUUID();
  sessionStorage.setItem(keyName(companyId), key);
  return key;
}

function clearKey(companyId: string) {
  sessionStorage.removeItem(keyName(companyId));
}

export function useBilling() {
  const { toast } = useToast();
  const { companyId, refresh: refreshProfile } = useCompanyProfile();

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [overview, setOverview] = useState<BillingOverview | null>(null);
  const [isPaying, setIsPaying] = useState(false);
  /** The prompt is on the phone and the result is not known yet. */
  const [awaitingPin, setAwaitingPin] = useState(false);
  const [phoneNumber, setPhoneNumber] = useState("");

  const [txFilter, setTxFilter] = useState<"all" | "paid" | "pending">("all");
  const [txSearch, setTxSearch] = useState("");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [checkingRef, setCheckingRef] = useState<string | null>(null);

  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const fetchOverview = useCallback(async () => {
    if (!companyId) return;
    try {
      const response = await authedFetch(`/api/billing/current?companyId=${companyId}`);
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Billing could not be loaded.");
      if (!mounted.current) return;
      setOverview(data as BillingOverview);
      setLoadError(null);
    } catch (error) {
      if (!mounted.current) return;
      setLoadError(userMessage(error, "Billing could not be loaded."));
    } finally {
      if (mounted.current) setLoading(false);
    }
  }, [companyId]);

  useEffect(() => {
    const timer = setTimeout(() => void fetchOverview(), 0);
    return () => clearTimeout(timer);
  }, [fetchOverview]);

  const loadBillingData = useCallback(
    async (isManualRefresh = false) => {
      if (isManualRefresh) setRefreshing(true);
      await fetchOverview();
      if (mounted.current) setRefreshing(false);
    },
    [fetchOverview]
  );

  const fetchStatus = async (reference: string): Promise<PaymentStatus> => {
    const response = await authedFetch(`/api/payhero/status?reference=${encodeURIComponent(reference)}`);
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Failed to check status");
    return data.status as PaymentStatus;
  };

  /** Resolves with the final status, or "pending" when M-Pesa is still undecided. */
  const waitForResult = async (reference: string): Promise<PaymentStatus> => {
    for (let attempt = 0; attempt < POLL_ATTEMPTS && mounted.current; attempt++) {
      await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
      try {
        const status = await fetchStatus(reference);
        if (status !== "pending") return status;
      } catch {
        // A failed poll says nothing about the payment. Try again.
      }
    }
    return "pending";
  };

  const finishPayment = async (status: PaymentStatus) => {
    if (!companyId || !mounted.current) return;
    if (status !== "pending") clearKey(companyId);
    await loadBillingData(true);
    if (status === "paid") {
      // Also clears the lock screen.
      await refreshProfile();
      toast({ type: "success", title: "Payment received", description: "Thank you. It is in your payment history." });
    } else if (status === "pending") {
      toast({
        type: "info",
        title: "Still waiting for M-Pesa",
        description: "Press Check again in the payment history in a minute. Do not pay twice.",
      });
    } else {
      toast({
        type: "error",
        title: `Payment ${PAYMENT_STATUS[status].label.toLowerCase()}`,
        description: PAYMENT_STATUS[status].next,
      });
    }
  };

  const handlePayment = async () => {
    if (!overview) return;
    if (!companyId || phoneNumber.length < 9) {
      toast({
        type: "error",
        title: "Check the phone number",
        description: "Enter the 9 digits after +254, for example 712 345 678.",
      });
      return;
    }

    const send = async () => {
      const idempotencyKey = currentKey(companyId);
      const response = await authedFetch("/api/payhero/initiate", {
        method: "POST",
        headers: { "Content-Type": "application/json", "Idempotency-Key": idempotencyKey },
        body: JSON.stringify({
          companyId,
          phoneNumber: phoneNumber.trim(),
          idempotencyKey,
          expectedAmount: overview.quote.amount,
        }),
      });
      return { response, data: await response.json() };
    };

    setIsPaying(true);
    try {
      let { response, data } = await send();
      if (data.code === "payment_finished") {
        // The earlier attempt under this key ended, so this click starts a new one.
        clearKey(companyId);
        ({ response, data } = await send());
      }

      if (data.quote) {
        const quote = data.quote as BillingQuote;
        setOverview((prev) => (prev ? { ...prev, quote } : prev));
      }
      if (!response.ok) throw new Error(data.error || "Payment initialization failed");

      if (data.status === "paid") {
        await finishPayment("paid");
        return;
      }
      toast({
        type: "success",
        title: "M-Pesa prompt sent",
        description: "Enter your M-Pesa PIN on your phone.",
      });
      setAwaitingPin(true);
      void loadBillingData(true);
      await finishPayment(await waitForResult(data.reference));
    } catch (error) {
      toast({
        type: "error",
        title: "Payment not started",
        description: userMessage(error, "No prompt was sent. Try again."),
      });
    } finally {
      if (mounted.current) {
        setIsPaying(false);
        setAwaitingPin(false);
      }
    }
  };

  const handleCheckStatus = async (reference: string) => {
    setCheckingRef(reference);
    try {
      await finishPayment(await fetchStatus(reference));
    } catch (error) {
      toast({
        type: "error",
        title: "Status not known yet",
        description: userMessage(error, "The payment could not be checked. Try again in a minute."),
      });
    } finally {
      setCheckingRef(null);
    }
  };

  const handleCopyRef = async (refText: string) => {
    if (!(await copyTextToClipboard(refText))) {
      toast({ type: "error", title: "Reference not copied", description: `Write it down: ${refText}` });
      return;
    }
    setCopiedId(refText);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const formatDate = (date: Date | string) =>
    new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" }).format(
      new Date(date)
    );

  const formatPhoneDisplay = (digits: string) => {
    if (digits.length <= 3) return digits;
    if (digits.length <= 6) return `${digits.slice(0, 3)} ${digits.slice(3)}`;
    return `${digits.slice(0, 3)} ${digits.slice(3, 6)} ${digits.slice(6)}`;
  };

  const transactions = overview?.transactions ?? [];
  const filteredTransactions = transactions.filter((tx) => {
    if (txFilter === "paid" && tx.status !== "paid") return false;
    if (txFilter === "pending" && tx.status === "paid") return false;

    const q = txSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      Boolean(tx.tracking_id?.toLowerCase().includes(q)) ||
      String(tx.amount).includes(q) ||
      formatDate(tx.created_at).toLowerCase().includes(q)
    );
  });

  return {
    loading,
    refreshing,
    loadError,
    quote: overview?.quote ?? null,
    isLocked: overview?.isLocked ?? false,
    totalPaid: overview?.totalPaid ?? 0,
    transactions,
    isPaying,
    awaitingPin,
    phoneNumber,
    setPhoneNumber,
    txFilter,
    setTxFilter,
    txSearch,
    setTxSearch,
    copiedId,
    checkingRef,
    loadBillingData,
    handlePayment,
    handleCheckStatus,
    handleCopyRef,
    formatDate,
    formatPhoneDisplay,
    filteredTransactions,
  };
}
