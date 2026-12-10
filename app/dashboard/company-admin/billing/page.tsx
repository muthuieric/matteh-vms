"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  CreditCard,
  Loader2,
  CheckCircle2,
  Clock,
  XCircle,
  Receipt,
  Calendar,
  ShieldCheck,
  RefreshCw,
  ArrowUpRight,
  Copy,
  Check,
  Search,
  Users,
  Wallet,
  Sparkles,
} from "lucide-react";
import { useToast } from "@/components/ui/toast";
import { Label } from "@/components/ui/label";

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

export default function BillingPage() {
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [companyId, setCompanyId] = useState<string | null>(null);

  // Synchronized Billing States
  const [visitorCount, setVisitorCount] = useState(0);
  const [amountDue, setAmountDue] = useState(0);
  const [periodStart, setPeriodStart] = useState<Date | null>(null);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [isPaying, setIsPaying] = useState(false);
  const [phoneNumber, setPhoneNumber] = useState("");
  const [sessionToken, setSessionToken] = useState("");

  // Table Filters & UX Helpers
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

        // 1. Fetch All Transactions for History Table
        const { data: txData } = await supabase
          .from("transactions")
          .select("*")
          .eq("company_id", profile.company_id)
          .order("created_at", { ascending: false });

        setTransactions(txData || []);

        // 2. SYNCHRONIZED CALCULATION LOGIC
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

        // 3. Count UNPAID visitors since the calculated reset date
        const { count } = await supabase
          .from("visitors")
          .select("*", { count: "exact", head: true })
          .eq("company_id", profile.company_id)
          .gte("created_at", countStartDate);

        const unpaidVisitors = count || 0;
        setVisitorCount(unpaidVisitors);

        // 4. Calculate Total Due (KES 3 per visitor)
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
      const response = await fetch("/api/payhero/initiate", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${sessionToken}`,
        },
        body: JSON.stringify({ companyId, phoneNumber: phoneNumber.trim() }),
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
      console.error(error);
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
      const response = await fetch(`/api/payhero/status?reference=${reference}`, {
        headers: { Authorization: `Bearer ${sessionToken}` },
      });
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

  // Filtered Transactions & Total Settled Stat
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

  return (
    <div className="min-h-screen bg-[#F5F7FA] text-[#26384D] overflow-x-hidden">
      {/* EXECUTIVE NAVY HERO HEADER */}
      <header className="relative bg-[#0D2842] text-white border-b border-white/10 overflow-hidden">
        {/* Subtle geometric corner triangle matching RegisterPage */}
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
                Pay-as-you-go visitor check-in billing at KES 3.00 per verified entry, settled instantly via M-Pesa STK Push.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 self-start md:self-auto">
              <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#C9D3DF] bg-[#102A47] px-3.5 py-2.5 rounded-lg border border-[#0A7BA7]/40">
                <ShieldCheck className="w-4 h-4 text-[#F68220]" />
                Encrypted M-Pesa Gateway
              </div>
            </div>
          </div>

          {/* 3-Card Navy Summary Strip inside Hero */}
          {!loading && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
              <div className="rounded-[12px] bg-[#102A47] border border-[#0A7BA7]/35 p-5 flex items-center justify-between">
                <div>
                  <p className="m-0 text-[11px] font-semibold tracking-[0.14em] text-[#B8C4D2] uppercase">
                    Unbilled Check-Ins
                  </p>
                  <p className="m-0 mt-1.5 text-2xl font-bold text-white">
                    {visitorCount.toLocaleString()}{" "}
                    <span className="text-xs font-normal text-[#B8C4D2]">visitors</span>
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
                    {periodStart ? formatDate(periodStart) : "—"}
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
                    KES {totalPaidAllTime.toLocaleString()}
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

      {/* MAIN CONTENT */}
      <main className="max-w-7xl mx-auto px-6 sm:px-10 py-8 sm:py-10">
        {loading ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 animate-pulse">
            <div className="lg:col-span-5">
              <div className="h-[430px] bg-[#E8EEF4] border border-[#DCE2EA] rounded-[12px] w-full" />
            </div>
            <div className="lg:col-span-7">
              <div className="h-[430px] bg-[#E8EEF4] border border-[#DCE2EA] rounded-[12px] w-full" />
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* LEFT COLUMN: STATEMENT & INSTANT SETTLEMENT (5 cols) */}
            <div className="lg:col-span-5">
              <div className="bg-[#FFFFFF] border border-[#DCE2EA] rounded-[12px] overflow-hidden">
                {/* Top Status Accent Bar */}
                <div
                  className={`h-1.5 w-full ${
                    amountDue > 0 ? "bg-[#F68220]" : "bg-[#0A6A90]"
                  }`}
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
                  {/* Visual Formula Box */}
                  <div className="rounded-xl bg-[#F8FAFC] border border-[#DCE2EA] p-5 space-y-4">
                    <div className="flex items-center justify-between text-sm">
                      <span className="text-[#4A5B70]">Unpaid visitor entries</span>
                      <span className="font-bold text-[#0D2842]">{visitorCount}</span>
                    </div>
                    <div className="flex items-center justify-between text-sm">
                      <span className="text-[#4A5B70]">Metered unit rate</span>
                      <span className="font-semibold text-[#0D2842]">KES 3.00 / visitor</span>
                    </div>
                    <div className="pt-3.5 border-t border-dashed border-[#C3CCD8] flex items-baseline justify-between">
                      <div>
                        <p className="m-0 text-xs font-semibold uppercase tracking-[0.12em] text-[#0A6A90]">
                          Total Payable
                        </p>
                        <p className="m-0 text-[12px] text-[#4A5B70] mt-0.5">
                          {visitorCount} &times; KES 3.00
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

                  {/* M-Pesa STK Push Form */}
                  {amountDue > 0 ? (
                    <div className="space-y-4">
                      <div className="space-y-2">
                        <Label
                          htmlFor="billing-mpesa-phone"
                          className="text-[14px] font-medium text-[#0D2842]"
                        >
                          M-Pesa mobile number <span className="text-[#B4500A]">*</span>
                        </Label>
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
                          Your building account is active and up to date. Charges accrue automatically as new guests check in at the gate.
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* RIGHT COLUMN: PAYMENT HISTORY LEDGER (7 cols) */}
            <div className="lg:col-span-7">
              <div className="bg-[#FFFFFF] border border-[#DCE2EA] rounded-[12px] overflow-hidden">
                <div className="p-6 sm:p-8 border-b border-[#DCE2EA] space-y-5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                      <p className="m-0 text-[11px] font-semibold tracking-[0.14em] text-[#0A6A90] uppercase">
                        SETTLEMENT LEDGER
                      </p>
                      <h2 className="m-0 mt-1 text-xl font-bold text-[#0D2842]">
                        Payment History
                      </h2>
                    </div>

                    <button
                      type="button"
                      onClick={() => loadBillingData(true)}
                      disabled={refreshing}
                      className="inline-flex items-center justify-center h-10 px-4 rounded-lg border border-[#0D2842] bg-white text-[#0D2842] text-sm font-semibold hover:bg-[#F5F7FA] transition-colors self-start sm:self-auto cursor-pointer disabled:opacity-50"
                    >
                      <RefreshCw
                        className={`w-4 h-4 mr-2 text-[#0A6A90] ${
                          refreshing ? "animate-spin" : ""
                        }`}
                      />
                      Refresh
                    </button>
                  </div>

                  {/* Filter Tabs & Reference Search */}
                  {transactions.length > 0 && (
                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-1">
                      <div className="flex bg-[#F5F7FA] p-1 rounded-lg border border-[#DCE2EA]">
                        <button
                          type="button"
                          onClick={() => setTxFilter("all")}
                          className={`flex-1 sm:flex-none px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                            txFilter === "all"
                              ? "bg-[#0D2842] text-white"
                              : "text-[#4A5B70] hover:text-[#0D2842]"
                          }`}
                        >
                          All ({transactions.length})
                        </button>
                        <button
                          type="button"
                          onClick={() => setTxFilter("paid")}
                          className={`flex-1 sm:flex-none px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                            txFilter === "paid"
                              ? "bg-[#0A6A90] text-white"
                              : "text-[#4A5B70] hover:text-[#0D2842]"
                          }`}
                        >
                          Settled
                        </button>
                        <button
                          type="button"
                          onClick={() => setTxFilter("pending")}
                          className={`flex-1 sm:flex-none px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                            txFilter === "pending"
                              ? "bg-[#F68220] text-[#0D2842]"
                              : "text-[#4A5B70] hover:text-[#0D2842]"
                          }`}
                        >
                          Pending / Other
                        </button>
                      </div>

                      <div className="relative sm:w-56">
                        <Search className="absolute left-3 top-2.5 h-4 w-4 text-[#4A5B70]" />
                        <input
                          type="text"
                          value={txSearch}
                          onChange={(e) => setTxSearch(e.target.value)}
                          placeholder="Filter reference or amount..."
                          className="w-full h-9 pl-9 pr-3 rounded-lg border border-[#C3CCD8] bg-[#F8FAFC] text-xs text-[#0D2842] placeholder:text-[#4A5B70] focus:bg-white focus:outline-none focus:border-[#0A6A90]"
                        />
                      </div>
                    </div>
                  )}
                </div>

                <div>
                  {transactions.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-16 text-center px-6">
                      <div className="w-14 h-14 bg-[#E8EEF4] border border-[#DCE2EA] rounded-xl flex items-center justify-center mb-4">
                        <Receipt className="w-7 h-7 text-[#0A6A90]" />
                      </div>
                      <h3 className="m-0 text-base font-bold text-[#0D2842]">
                        No Settlements Recorded Yet
                      </h3>
                      <p className="m-0 text-sm text-[#4A5B70] max-w-sm mt-1.5 leading-relaxed">
                        Once you complete your first M-Pesa payment for visitor check-ins, your receipt reference and timestamp will appear here.
                      </p>
                    </div>
                  ) : filteredTransactions.length === 0 ? (
                    <div className="py-12 text-center px-6">
                      <p className="m-0 text-sm text-[#4A5B70]">
                        No transactions match your current filter.
                      </p>
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <Table>
                        <TableHeader className="bg-[#F8FAFC]">
                          <TableRow className="border-[#DCE2EA]">
                            <TableHead className="font-semibold text-[#0D2842]">
                              Date &amp; Time
                            </TableHead>
                            <TableHead className="font-semibold text-[#0D2842]">
                              Reference ID
                            </TableHead>
                            <TableHead className="font-semibold text-[#0D2842] text-right">
                              Amount
                            </TableHead>
                            <TableHead className="font-semibold text-[#0D2842] text-center">
                              Status
                            </TableHead>
                            <TableHead className="font-semibold text-[#0D2842] text-right">
                              Verify
                            </TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {filteredTransactions.map((tx) => {
                            const statusUpper = tx.status?.toUpperCase() || "PENDING";
                            let StatusIcon = Clock;
                            let statusColor =
                              "text-[#B4500A] bg-[#FFF4EB] border-[#F68220]/30";

                            if (
                              statusUpper === "COMPLETED" ||
                              statusUpper === "SUCCESS" ||
                              statusUpper === "PAID"
                            ) {
                              StatusIcon = CheckCircle2;
                              statusColor =
                                "text-[#0A6A90] bg-[#E8EEF4] border-[#0A6A90]/20";
                            } else if (
                              statusUpper === "FAILED" ||
                              statusUpper === "CANCELLED"
                            ) {
                              StatusIcon = XCircle;
                              statusColor =
                                "text-[#B4500A] bg-[#FFF0EC] border-[#B4500A]/30";
                            }

                            const reference =
                              tx.checkout_request_id ||
                              tx.tracking_id ||
                              tx.external_reference ||
                              tx.id;

                            const canVerify =
                              statusUpper === "PENDING" ||
                              statusUpper === "QUEUED" ||
                              statusUpper === "PROCESSING";

                            return (
                              <TableRow
                                key={tx.id}
                                className="hover:bg-[#F5F7FA] transition-colors border-[#DCE2EA]"
                              >
                                <TableCell className="whitespace-nowrap">
                                  <div className="font-semibold text-[#0D2842]">
                                    {formatDate(tx.created_at)}
                                  </div>
                                  <div className="text-xs text-[#4A5B70] mt-0.5">
                                    {new Date(tx.created_at).toLocaleTimeString([], {
                                      hour: "2-digit",
                                      minute: "2-digit",
                                    })}
                                  </div>
                                </TableCell>

                                <TableCell className="font-mono text-xs text-[#4A5B70]">
                                  {tx.tracking_id ? (
                                    <button
                                      type="button"
                                      onClick={() => handleCopyRef(tx.tracking_id)}
                                      className="inline-flex items-center gap-1.5 max-w-[175px] text-left hover:text-[#0D2842] transition-colors cursor-pointer group"
                                      title="Click to copy reference"
                                    >
                                      <span className="truncate">{tx.tracking_id}</span>
                                      {copiedId === tx.tracking_id ? (
                                        <Check className="w-3.5 h-3.5 text-[#0A6A90] shrink-0" />
                                      ) : (
                                        <Copy className="w-3.5 h-3.5 text-[#B8C4D2] group-hover:text-[#0A6A90] shrink-0" />
                                      )}
                                    </button>
                                  ) : (
                                    "—"
                                  )}
                                </TableCell>

                                <TableCell className="font-bold text-[#0D2842] whitespace-nowrap text-right">
                                  KES {Number(tx.amount || 0).toLocaleString()}
                                </TableCell>

                                <TableCell className="text-center">
                                  <span
                                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-semibold uppercase tracking-wider border ${statusColor} whitespace-nowrap`}
                                  >
                                    <StatusIcon className="w-3.5 h-3.5" />
                                    {tx.status || "PENDING"}
                                  </span>
                                </TableCell>

                                <TableCell className="text-right">
                                  {canVerify ? (
                                    <button
                                      type="button"
                                      onClick={() => handleCheckStatus(reference)}
                                      disabled={checkingRef === reference}
                                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-[#C3CCD8] bg-[#F8FAFC] hover:bg-[#E8EEF4] text-xs font-semibold text-[#0D2842] transition-colors cursor-pointer disabled:opacity-50"
                                      title="Check M-Pesa payment status"
                                    >
                                      <RefreshCw
                                        className={`w-3.5 h-3.5 text-[#0A6A90] ${
                                          checkingRef === reference ? "animate-spin" : ""
                                        }`}
                                      />
                                      Check
                                    </button>
                                  ) : (
                                    <span className="text-xs text-[#B8C4D2]">—</span>
                                  )}
                                </TableCell>
                              </TableRow>
                            );
                          })}
                        </TableBody>
                      </Table>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}