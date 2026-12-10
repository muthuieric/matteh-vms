"use client";

import React, { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { PageHeader } from "@/components/PageHeader";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Input } from "@/components/ui/input";
import { Loader2, Receipt, AlertCircle, Building2, Search, CalendarDays, Smartphone } from "lucide-react";

type Transaction = {
  id: string;
  created_at: string;
  amount: number;
  tracking_id: string;
  provider: string | null;
  provider_reference: string | null;
  external_reference: string | null;
  status: string;
  companies: { name: string; subscription_status: string | null } | null;
};

const getPlanLabel = (status: string | null | undefined) => {
  switch (status) {
    case "basic":
      return "Basic Plan";
    case "paid":
      return "Paid Plan";
    case "trial":
      return "Free Trial";
    default:
      return "Unpaid";
  }
};

const getPlanColor = (status: string | null | undefined) => {
  switch (status) {
    case "basic":
      return "text-[#0A6A90] bg-[#E6F4F9] border-[#0A7BA7]/30";
    case "paid":
      return "text-[#0D2842] bg-[#E8EEF4] border-[#C3CCD8]";
    case "trial":
      return "text-[#B4500A] bg-[#FFF4EB] border-[#F68220]/35";
    default:
      return "text-[#B4500A] bg-[#FFF4EB] border-[#B4500A]/30";
  }
};

const getPayHeroReference = (tx: Transaction) =>
  tx.provider_reference || tx.external_reference || tx.tracking_id || "—";

export default function SuperadminTransactionsPage() {
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [searchTerm, setSearchTerm] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");

  useEffect(() => {
    fetchTransactions();

    const channel = supabase
      .channel("global_transactions_changes")
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "transactions",
        },
        () => {
          fetchTransactions();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  const fetchTransactions = async () => {
    setLoading(true);
    setError(null);

    try {
      const { data: txData, error: txError } = await supabase
        .from("transactions")
        .select(
          "id, created_at, amount, tracking_id, provider, provider_reference, external_reference, status, companies(name, subscription_status)"
        )
        .order("created_at", { ascending: false });

      if (txError) throw txError;

      const formattedData: Transaction[] = (txData || []).map((tx) => {
        const row = tx as {
          id: string;
          created_at: string;
          amount: number;
          tracking_id: string;
          provider: string | null;
          provider_reference: string | null;
          external_reference: string | null;
          status: string;
          companies: unknown;
        };
        return {
          id: row.id,
          created_at: row.created_at,
          amount: row.amount,
          tracking_id: row.tracking_id,
          provider: row.provider ?? null,
          provider_reference: row.provider_reference ?? null,
          external_reference: row.external_reference ?? null,
          status: row.status,
          companies: (Array.isArray(row.companies)
            ? row.companies[0]
            : row.companies) as Transaction["companies"],
        };
      });

      setTransactions(formattedData);
    } catch (err) {
      console.error("Error fetching master transactions:", err);
      setError(err instanceof Error ? err.message : "An error occurred while loading the global transaction history.");
    } finally {
      setLoading(false);
    }
  };

  const filteredTransactions = transactions.filter((tx) => {
    const query = searchTerm.toLowerCase();
    const matchesSearch =
      (tx.companies?.name || "").toLowerCase().includes(query) ||
      tx.tracking_id.toLowerCase().includes(query) ||
      (tx.provider_reference || "").toLowerCase().includes(query) ||
      (tx.external_reference || "").toLowerCase().includes(query);

    let matchesDate = true;
    const txDate = new Date(tx.created_at).getTime();

    if (startDate) {
      const start = new Date(startDate).getTime();
      if (txDate < start) matchesDate = false;
    }

    if (endDate) {
      const end = new Date(endDate);
      end.setHours(23, 59, 59, 999);
      if (txDate > end.getTime()) matchesDate = false;
    }

    return matchesSearch && matchesDate;
  });

  return (
    <div className="min-h-screen bg-[#F5F7FA] text-[#26384D] pb-12">
      <PageHeader
        sectionLabel="PLATFORM CONTROL"
        title="Master Ledger"
        description="View every transaction processed across all client companies."
      />

      <div className="mx-auto max-w-6xl px-4 md:px-6 lg:px-10 mt-6 md:mt-8 space-y-6 md:space-y-8">
        {error && (
          <div className="bg-[#FFF4EB] text-[#B4500A] p-4 rounded-[12px] border border-[#F68220]/40 flex items-start gap-3">
            <AlertCircle className="w-5 h-5 mt-0.5 shrink-0 text-[#F68220]" />
            <p className="m-0 font-medium text-sm leading-snug">{error}</p>
          </div>
        )}

        <div className="rounded-[12px] border border-[#DCE2EA] bg-[#FFFFFF] overflow-hidden">
          <div className="p-6 space-y-5 border-b border-[#DCE2EA]">
            <div>
              <p className="m-0 text-[11px] font-semibold tracking-[0.12em] text-[#0A6A90] uppercase">
                PAYMENT RECEIPTS
              </p>
              <h2 className="m-0 mt-1 text-lg font-bold text-[#0D2842]">Global Transaction History</h2>
              <p className="m-0 mt-1 text-sm text-[#4A5B70]">
                Real-time PayHero M-Pesa payment receipts across all workspaces.
              </p>
            </div>

            <div className="flex flex-col md:flex-row gap-3.5">
              <div className="relative flex-1">
                <Search className="absolute left-3.5 top-3.5 h-4 w-4 text-[#4A5B70]" />
                <Input
                  placeholder="Search company or tracking ID..."
                  className="pl-10 h-[44px] rounded-lg border-[#C3CCD8] bg-[#F8FAFC] text-[#0D2842] focus:bg-white w-full"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                />
              </div>

              <div className="flex flex-col sm:flex-row items-center gap-2 w-full md:w-auto">
                <Input
                  type="date"
                  className="h-[44px] rounded-lg border-[#C3CCD8] bg-[#F8FAFC] focus:bg-white w-full sm:w-[148px] text-[#0D2842] text-xs sm:text-sm"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                />
                <span className="text-[#4A5B70] text-sm font-medium hidden sm:block">to</span>
                <Input
                  type="date"
                  className="h-[44px] rounded-lg border-[#C3CCD8] bg-[#F8FAFC] focus:bg-white w-full sm:w-[148px] text-[#0D2842] text-xs sm:text-sm"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                />
              </div>
            </div>
          </div>

          <div>
            {loading ? (
              <div className="text-center py-14 text-[#4A5B70]">
                <Loader2 className="w-8 h-8 animate-spin mx-auto mb-3 text-[#0A6A90]" />
                <p className="m-0 text-sm font-medium">Loading master ledger...</p>
              </div>
            ) : transactions.length === 0 ? (
              <div className="text-center py-16 text-[#4A5B70] px-4">
                <div className="bg-[#F8FAFC] border border-[#DCE2EA] w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4">
                  <Receipt className="w-8 h-8 text-[#0A6A90]" />
                </div>
                <p className="m-0 font-bold text-[#0D2842] text-lg">No transactions found</p>
                <p className="m-0 text-sm mt-1 max-w-sm mx-auto">
                  No payments have been recorded on the platform yet.
                </p>
              </div>
            ) : filteredTransactions.length === 0 ? (
              <div className="text-center py-14 text-[#4A5B70] px-4">
                <p className="m-0 font-bold text-[#0D2842]">No matching results</p>
                <p className="m-0 text-sm mt-1">
                  Try adjusting your search or filters to find what you&apos;re looking for.
                </p>
              </div>
            ) : (
              <>
                {/* Desktop Table View */}
                <div className="hidden md:block overflow-x-auto">
                  <Table>
                    <TableHeader className="bg-[#F8FAFC] border-b border-[#DCE2EA]">
                      <TableRow>
                        <TableHead className="pl-6 py-3.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#4A5B70] whitespace-nowrap">
                          Date &amp; Time
                        </TableHead>
                        <TableHead className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#4A5B70] whitespace-nowrap">
                          Company
                        </TableHead>
                        <TableHead className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#4A5B70] whitespace-nowrap">
                          Plan
                        </TableHead>
                        <TableHead className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#4A5B70] whitespace-nowrap">
                          Amount (KES)
                        </TableHead>
                        <TableHead className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#4A5B70] whitespace-nowrap">
                          PayHero Reference
                        </TableHead>
                        <TableHead className="pr-6 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#4A5B70] whitespace-nowrap">
                          Status
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody className="divide-y divide-[#DCE2EA]">
                      {filteredTransactions.map((tx) => (
                        <TableRow key={tx.id} className="hover:bg-[#F8FAFC] transition-colors">
                          <TableCell className="pl-6 py-4 text-sm text-[#4A5B70] whitespace-nowrap">
                            {new Date(tx.created_at).toLocaleDateString("en-GB", {
                              day: "numeric",
                              month: "short",
                              year: "numeric",
                              hour: "2-digit",
                              minute: "2-digit",
                            })}
                          </TableCell>
                          <TableCell className="py-4 font-semibold text-[#0D2842] whitespace-nowrap">
                            <div className="flex items-center gap-2">
                              <Building2 className="w-4 h-4 text-[#0A6A90] shrink-0" />
                              <span className="truncate max-w-[200px] block">
                                {tx.companies?.name || "Unknown Company"}
                              </span>
                            </div>
                          </TableCell>
                          <TableCell className="py-4 whitespace-nowrap">
                            <span
                              className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold border ${getPlanColor(
                                tx.companies?.subscription_status
                              )}`}
                            >
                              {getPlanLabel(tx.companies?.subscription_status)}
                            </span>
                          </TableCell>
                          <TableCell className="py-4 font-bold font-mono text-[#0A6A90] text-base whitespace-nowrap">
                            {tx.amount.toLocaleString()}
                          </TableCell>
                          <TableCell className="py-4 text-xs text-[#4A5B70] font-mono tracking-tight whitespace-nowrap">
                            <div className="flex items-center gap-1.5">
                              <Smartphone className="w-3.5 h-3.5 text-[#0A6A90] shrink-0" />
                              {getPayHeroReference(tx)}
                            </div>
                          </TableCell>
                          <TableCell className="pr-6 py-4 whitespace-nowrap">
                            <span
                              className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold border ${
                                tx.status.toLowerCase() === "completed"
                                  ? "bg-[#E6F4F9] text-[#0A6A90] border-[#0A7BA7]/30"
                                  : tx.status.toLowerCase() === "failed"
                                  ? "bg-[#FFF4EB] text-[#B4500A] border-[#B4500A]/35"
                                  : "bg-[#FFF4EB] text-[#B4500A] border-[#F68220]/35"
                              }`}
                            >
                              {tx.status}
                            </span>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>

                {/* Mobile Stacked Cards */}
                <div className="md:hidden divide-y divide-[#DCE2EA]">
                  {filteredTransactions.map((tx) => (
                    <div key={tx.id} className="p-4 space-y-3 hover:bg-[#F8FAFC] transition-colors">
                      <div className="flex justify-between items-start gap-2">
                        <div className="font-semibold text-[#0D2842] flex items-start gap-2 leading-tight">
                          <Building2 className="w-4 h-4 text-[#0A6A90] shrink-0 mt-0.5" />
                          <span className="line-clamp-2">
                            {tx.companies?.name || "Unknown Company"}
                          </span>
                        </div>
                        <div className="font-bold font-mono text-[#0A6A90] text-right whitespace-nowrap">
                          {tx.amount.toLocaleString()}{" "}
                          <span className="text-xs font-medium text-[#4A5B70]">KES</span>
                        </div>
                      </div>

                      <div className="flex flex-wrap justify-between items-center gap-2 text-sm">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wider border ${getPlanColor(
                            tx.companies?.subscription_status
                          )}`}
                        >
                          {getPlanLabel(tx.companies?.subscription_status)}
                        </span>
                        <div className="flex items-center text-xs text-[#4A5B70] gap-1.5">
                          <CalendarDays className="w-3.5 h-3.5 text-[#0A6A90]" />
                          {new Date(tx.created_at).toLocaleDateString("en-GB", {
                            day: "numeric",
                            month: "short",
                            year: "numeric",
                          })}
                        </div>
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wider border ${
                            tx.status.toLowerCase() === "completed"
                              ? "bg-[#E6F4F9] text-[#0A6A90] border-[#0A7BA7]/30"
                              : tx.status.toLowerCase() === "failed"
                              ? "bg-[#FFF4EB] text-[#B4500A] border-[#B4500A]/35"
                              : "bg-[#FFF4EB] text-[#B4500A] border-[#F68220]/35"
                          }`}
                        >
                          {tx.status}
                        </span>
                      </div>

                      <div className="flex items-center justify-between bg-[#F8FAFC] p-2.5 rounded-lg border border-[#DCE2EA]">
                        <span className="text-[10px] uppercase font-semibold text-[#4A5B70] tracking-wider">
                          PayHero Ref
                        </span>
                        <span className="text-xs text-[#0D2842] font-mono tracking-tight">
                          {getPayHeroReference(tx)}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}