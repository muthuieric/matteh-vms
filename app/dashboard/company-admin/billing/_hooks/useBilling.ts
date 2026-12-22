"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { authedFetch } from "@/lib/client-api";
import { useToast } from "@/components/ui/toast";

type Transaction = {
  id: string;
  created_at: string;
  amount: number;
  tracking_id: string;
  status: string;
  provider?: string;
  checkout_request_id?: string;
  external_reference?: string;
};

export function useBilling() {
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [companyId, setCompanyId] = useState<string | null>(null);

  const [visitorCount, setVisitorCount] = useState(0);
  const [amountDue, setAmountDue] = useState(0);
  const [periodStart, setPeriodStart] = useState<Date | null>(null);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [isPaying, setIsPaying] = useState(false);
  const [phoneNumber, setPhoneNumber] = useState("");
  const [sessionToken, setSessionToken] = useState("");

  const [txFilter, setTxFilter] = useState<"all" | "paid" | "pending">("all");
  const [txSearch, setTxSearch] = useState("");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [checkingRef, setCheckingRef] = useState<string | null>(null);

  const loadBillingData = async (isManualRefresh = false) => {
    if (isManualRefresh) setRefreshing(true);

    const {
      data: { session },
    } = await supabase.auth.getSession();

    if (session?.access_token) {
      setSessionToken(session.access_token);
    }

    if (session?.user) {
      const { data: profile } = await supabase
        .from("profiles")
        .select("company_id")
        .eq("id", session.user.id)
        .single();

      if (profile?.company_id) {
        setCompanyId(profile.company_id);

        const { data: txData } = await supabase
          .from("transactions")
          .select("*")
          .eq("company_id", profile.company_id)
          .order("created_at", { ascending: false });

        setTransactions(txData || []);

        const { data: company } = await supabase
          .from("companies")
          .select("created_at")
          .eq("id", profile.company_id)
          .single();

        let countStartDate = company?.created_at || new Date(0).toISOString();
        let displayStartDate = new Date(countStartDate);

        if (txData && txData.length > 0) {
          const lastPaid = txData.find(
            (tx) =>
              tx.status &&
              ["COMPLETED", "SUCCESS", "PAID"].includes(tx.status.toUpperCase())
          );

          if (lastPaid) {
            countStartDate = lastPaid.created_at;
            displayStartDate = new Date(lastPaid.created_at);
          }
        }

        setPeriodStart(displayStartDate);

        const { count } = await supabase
          .from("visitors")
          .select("*", { count: "exact", head: true })
          .eq("company_id", profile.company_id)
          .gte("created_at", countStartDate);

        const unpaidVisitors = count || 0;
        setVisitorCount(unpaidVisitors);
        setAmountDue(unpaidVisitors * 3);
      }
    }

    setLoading(false);
    setRefreshing(false);
  };

  useEffect(() => {
    loadBillingData();
  }, []);

  const handlePayment = async () => {
    if (!companyId || phoneNumber.length < 9) {
      toast({
        type: "error",
        title: "Valid mobile number required",
        description: "Enter your 9-digit Safaricom or Airtel number (e.g. 712345678).",
      });
      return;
    }

    setIsPaying(true);

    try {
      const idempotencyKey =
        typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
          ? crypto.randomUUID()
          : `pay-${companyId}-${Date.now()}`;

      const response = await authedFetch("/api/payhero/initiate", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": idempotencyKey,
        },
        body: JSON.stringify({
          companyId,
          phoneNumber: phoneNumber.trim(),
          idempotencyKey,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Payment initialization failed");
      }

      toast({
        type: "success",
        title: "M-Pesa prompt sent",
        description:
          data.message || "Check your phone and enter your M-Pesa PIN to complete payment.",
      });

      setTimeout(() => {
        loadBillingData(true);
      }, 3500);
    } catch (error) {
      toast({
        type: "error",
        title: "Payment failed",
        description:
          error instanceof Error
            ? error.message
            : "An error occurred starting the payment. Please try again.",
      });
    } finally {
      setIsPaying(false);
    }
  };

  const handleCheckStatus = async (reference: string) => {
    setCheckingRef(reference);
    try {
      const response = await authedFetch(
        `/api/payhero/status?reference=${encodeURIComponent(reference)}`,
        { headers: {} }
      );
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Failed to check status");
      }

      toast({
        type: data.status === "paid" ? "success" : "info",
        title: `Payment ${data.status}`,
        description: `Transaction status: ${data.status}`,
      });

      if (data.status === "paid") {
        await loadBillingData(true);
      }
    } catch (error) {
      toast({
        type: "error",
        title: "Status check failed",
        description: error instanceof Error ? error.message : "Could not check payment status.",
      });
    } finally {
      setCheckingRef(null);
    }
  };

  const handleCopyRef = (refText: string) => {
    navigator.clipboard.writeText(refText);
    setCopiedId(refText);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const formatDate = (date: Date | string) => {
    return new Intl.DateTimeFormat("en-GB", {
      day: "numeric",
      month: "short",
      year: "numeric",
    }).format(new Date(date));
  };

  const formatPhoneDisplay = (digits: string) => {
    if (digits.length <= 3) return digits;
    if (digits.length <= 6) return `${digits.slice(0, 3)} ${digits.slice(3)}`;
    return `${digits.slice(0, 3)} ${digits.slice(3, 6)} ${digits.slice(6)}`;
  };

  const totalPaidAllTime = transactions
    .filter((tx) => ["COMPLETED", "SUCCESS", "PAID"].includes((tx.status || "").toUpperCase()))
    .reduce((sum, tx) => sum + Number(tx.amount || 0), 0);

  const filteredTransactions = transactions.filter((tx) => {
    const statusUpper = (tx.status || "PENDING").toUpperCase();
    const isPaid = ["COMPLETED", "SUCCESS", "PAID"].includes(statusUpper);

    if (txFilter === "paid" && !isPaid) return false;
    if (txFilter === "pending" && isPaid) return false;

    if (txSearch.trim()) {
      const q = txSearch.toLowerCase();
      const matchRef = tx.tracking_id?.toLowerCase().includes(q);
      const matchAmt = String(tx.amount).includes(q);
      const matchDate = formatDate(tx.created_at).toLowerCase().includes(q);
      return matchRef || matchAmt || matchDate;
    }

    return true;
  });

  return {
    loading,
    refreshing,
    companyId,
    visitorCount,
    amountDue,
    periodStart,
    transactions,
    isPaying,
    phoneNumber,
    setPhoneNumber,
    sessionToken,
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
    totalPaidAllTime,
    filteredTransactions,
  };
}
