"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Lock,
  Unlock,
  Loader2,
  CreditCard,
  Building2,
  CalendarDays,
  Search,
  Filter,
  AlertTriangle,
  CheckCircle2,
  Download,
  RefreshCw,
  ShieldAlert,
} from "lucide-react";

import { supabase } from "@/lib/supabase";
import { authedFetch } from "@/lib/client-api";
import { useCompanyProfile } from "@/hooks/useCompanyProfile";
import { useToast } from "@/components/ui/toast";
import { PageHeader } from "@/components/PageHeader";
import { ConfirmDialog } from "@/components/ui/dialogs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

type Company = {
  id: string;
  name: string;
  logo_url: string | null;
  subscription_status: "trial" | "paid" | "unpaid";
  amount_paid: number;
  is_locked: boolean;
  created_at?: string | null;
  subscription_ends_at: string | null;
  deleted_at?: string | null;
};

type BillingState = "trial" | "paid" | "expired";

function isSafeImageUrl(url?: string | null): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:";
  } catch {
    return url.startsWith("/");
  }
}

function getBillingState(company: Company, nowMs: number): BillingState {
  const endsMs = company.subscription_ends_at
    ? new Date(company.subscription_ends_at).getTime()
    : NaN;
  const isExpired = Number.isNaN(endsMs) || endsMs <= nowMs;

  if (isExpired || company.subscription_status === "unpaid") {
    return "expired";
  }
  if (company.subscription_status === "paid") {
    return "paid";
  }
  return "trial";
}

function getDaysRemaining(endsAt: string | null, nowMs: number): number | null {
  if (!endsAt) return null;
  const endsMs = new Date(endsAt).getTime();
  if (Number.isNaN(endsMs)) return null;
  return Math.ceil((endsMs - nowMs) / (1000 * 60 * 60 * 24));
}

function getBillingLabel(state: BillingState): string {
  switch (state) {
    case "paid":
      return "Active (Paid)";
    case "trial":
      return "1-Month Free Trial";
    case "expired":
      return "Expired / Unpaid";
  }
}

function getBillingBadgeClasses(state: BillingState): string {
  switch (state) {
    case "paid":
      return "bg-[#E6F4F9] text-[#0A6A90] border-[#0A7BA7]/30";
    case "trial":
      return "bg-[#E8EEF4] text-[#0D2842] border-[#C3CCD8]";
    case "expired":
      return "bg-[#FFF4EB] text-[#B4500A] border-[#F68220]/35";
  }
}

function escapeCsvCell(value: string | number | boolean): string {
  const str = String(value ?? "");
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str; // Mitigate CSV formula injection
  return `"${safe.replace(/"/g, '""')}"`;
}

export default function SuperadminBillingPage() {
  const { toast } = useToast();
  const { profile, loading: profileLoading } = useCompanyProfile();
  const isSuperAdmin = profile?.role === "super_admin" || profile?.role === "superadmin";

  const [companies, setCompanies] = useState<Company[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busyCompanyId, setBusyCompanyId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | BillingState | "expiring">("all");
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [pendingLockCompany, setPendingLockCompany] = useState<Company | null>(null);

  const reloadTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const fetchCompanies = useCallback(async (isManualRefresh = false) => {
    if (isManualRefresh) setRefreshing(true);
    setErrorMsg(null);

    const { data, error } = await supabase
      .from("companies")
      .select(
        "id, name, logo_url, subscription_status, amount_paid, is_locked, created_at, subscription_ends_at, deleted_at"
      )
      .is("deleted_at", null)
      .order("created_at", { ascending: false });

    if (error) {
      setErrorMsg("Failed to load billing records.");
      setLoading(false);
      setRefreshing(false);
      return;
    }

    const formatted: Company[] = (data || []).map((raw) => {
      const rawStatus = (raw.subscription_status || "unpaid").toLowerCase();
      const normalizedStatus: Company["subscription_status"] =
        rawStatus === "paid" || rawStatus === "basic"
          ? "paid"
          : rawStatus === "trial"
          ? "trial"
          : "unpaid";

      const numericAmount = Number(raw.amount_paid);
      return {
        id: raw.id,
        name: raw.name,
        logo_url: raw.logo_url ?? null,
        subscription_status: normalizedStatus,
        amount_paid: Number.isFinite(numericAmount) && numericAmount >= 0 ? numericAmount : 0,
        is_locked: Boolean(raw.is_locked),
        created_at: raw.created_at ?? null,
        subscription_ends_at: raw.subscription_ends_at ?? null,
        deleted_at: raw.deleted_at ?? null,
      };
    });

    setNowMs(Date.now());
    setCompanies(formatted);
    setLoading(false);
    setRefreshing(false);
  }, []);

  useEffect(() => {
    if (profileLoading) return;
    if (!isSuperAdmin) {
      setLoading(false);
      return;
    }

    void fetchCompanies(false);

    const channel = supabase
      .channel("companies_billing_changes")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "companies" },
        () => {
          if (reloadTimerRef.current) clearTimeout(reloadTimerRef.current);
          reloadTimerRef.current = setTimeout(() => {
            void fetchCompanies(false);
          }, 400);
        }
      )
      .subscribe();

    return () => {
      if (reloadTimerRef.current) clearTimeout(reloadTimerRef.current);
      void supabase.removeChannel(channel);
    };
  }, [profileLoading, isSuperAdmin, fetchCompanies]);

  const handleToggleLock = (company: Company) => {
    setPendingLockCompany(company);
  };

  const confirmToggleLock = async () => {
    const company = pendingLockCompany;
    if (!company) return;
    setPendingLockCompany(null);

    const nextLocked = !company.is_locked;
    setBusyCompanyId(company.id);
    try {
      const res = await authedFetch(`/api/superadmin/companies/${company.id}/lock`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ is_locked: nextLocked }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Failed to update tenant lock status.");

      setCompanies((prev) =>
        prev.map((c) => (c.id === company.id ? { ...c, is_locked: nextLocked } : c))
      );
      toast({
        type: "success",
        title: nextLocked ? "Tenant locked" : "Tenant unlocked",
        description: `${company.name} access has been updated.`,
      });
    } catch (err) {
      toast({
        type: "error",
        title: "Action failed",
        description: err instanceof Error ? err.message : "Could not update lock status.",
      });
    } finally {
      setBusyCompanyId(null);
    }
  };

  const stats = useMemo(() => {
    let totalRevenue = 0;
    let totalPaid = 0;
    let totalUnpaidOrExpired = 0;
    let expiringSoon = 0;

    for (const c of companies) {
      totalRevenue += c.amount_paid;
      const state = getBillingState(c, nowMs);
      if (state === "paid") totalPaid += 1;
      if (state === "expired") totalUnpaidOrExpired += 1;

      const days = getDaysRemaining(c.subscription_ends_at, nowMs);
      if (state !== "expired" && days !== null && days <= 7) {
        expiringSoon += 1;
      }
    }

    return {
      totalRevenue,
      totalPaid,
      totalUnpaidOrExpired,
      expiringSoon,
      totalCompanies: companies.length,
    };
  }, [companies, nowMs]);

  const filteredCompanies = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return companies.filter((company) => {
      const state = getBillingState(company, nowMs);
      const days = getDaysRemaining(company.subscription_ends_at, nowMs);

      const matchesSearch = !q || company.name.toLowerCase().includes(q);
      const matchesStatus =
        statusFilter === "all" ||
        (statusFilter === "expiring"
          ? state !== "expired" && days !== null && days <= 7
          : state === statusFilter);

      return matchesSearch && matchesStatus;
    });
  }, [companies, searchTerm, statusFilter, nowMs]);

  const handleExportCsv = () => {
    const headers = [
      "Company ID",
      "Company Name",
      "Billing Status",
      "Locked",
      "Valid Until",
      "Amount Paid (KES)",
    ];
    const rows = filteredCompanies.map((c) => [
      escapeCsvCell(c.id),
      escapeCsvCell(c.name),
      escapeCsvCell(getBillingLabel(getBillingState(c, nowMs))),
      escapeCsvCell(c.is_locked ? "Yes" : "No"),
      escapeCsvCell(c.subscription_ends_at || ""),
      escapeCsvCell(c.amount_paid),
    ]);
    const csv = [headers.map(escapeCsvCell).join(","), ...rows.map((r) => r.join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `matteh-billing-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  if (!profileLoading && !isSuperAdmin) {
    return (
      <div className="min-h-screen bg-[#F5F7FA] flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-[12px] border border-[#DCE2EA] bg-white p-7 text-center space-y-2">
          <ShieldAlert className="w-8 h-8 text-[#B4500A] mx-auto" />
          <h1 className="m-0 text-lg font-bold text-[#0D2842]">Access Denied</h1>
          <p className="m-0 text-sm text-[#4A5B70]">
            Super administrator privileges are required to view billing data.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F5F7FA] text-[#26384D] pb-12">
      <PageHeader
        sectionLabel="PLATFORM CONTROL"
        title="Billing & Revenue"
        description="Track 1-month free trials, active paid accounts, expiring renewals, and tenant lock states."
        actions={
          <div className="flex items-center gap-2.5">
            <Button
              type="button"
              variant="outline"
              onClick={() => void fetchCompanies(true)}
              disabled={refreshing || loading}
              className="h-10 px-3.5 rounded-lg border-white/25 bg-white/10 text-white hover:bg-white/15 hover:text-white cursor-pointer"
            >
              <RefreshCw className={`w-4 h-4 mr-1.5 text-[#F68220] ${refreshing ? "animate-spin" : ""}`} />
              Refresh
            </Button>
            <Button
              type="button"
              onClick={handleExportCsv}
              disabled={filteredCompanies.length === 0}
              className="h-10 px-4 rounded-lg bg-[#F68220] hover:bg-[#e57314] text-[#0D2842] font-bold cursor-pointer"
            >
              <Download className="w-4 h-4 mr-1.5" />
              Export CSV
            </Button>
          </div>
        }
      />

      <div className="mx-auto max-w-6xl px-4 md:px-6 lg:px-10 mt-6 md:mt-8 space-y-6 md:space-y-8">
        {errorMsg && (
          <div
            role="alert"
            className="rounded-[12px] border border-red-300 bg-red-50 px-5 py-4 text-sm text-red-800"
          >
            {errorMsg}
          </div>
        )}

        {/* Billing Stats Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-[12px] border border-[#DCE2EA] border-t-4 border-t-[#0A6A90] bg-[#FFFFFF] p-5">
            <div className="flex items-center justify-between">
              <div>
                <p className="m-0 text-[11px] font-semibold text-[#0A6A90] uppercase tracking-[0.12em]">
                  Total Revenue
                </p>
                <div className="text-2xl font-bold text-[#0D2842] mt-1.5 font-mono">
                  KES {stats.totalRevenue.toLocaleString()}
                </div>
              </div>
              <div className="p-3 bg-[#E6F4F9] text-[#0A6A90] rounded-xl border border-[#0A7BA7]/25">
                <CreditCard className="w-5 h-5" />
              </div>
            </div>
          </div>

          <div className="rounded-[12px] border border-[#DCE2EA] border-t-4 border-t-[#0D2842] bg-[#FFFFFF] p-5">
            <div className="flex items-center justify-between">
              <div>
                <p className="m-0 text-[11px] font-semibold text-[#0D2842] uppercase tracking-[0.12em]">
                  Active (Paid)
                </p>
                <div className="text-2xl font-bold text-[#0D2842] mt-1.5 font-mono">
                  {stats.totalPaid}
                </div>
              </div>
              <div className="p-3 bg-[#E8EEF4] text-[#0D2842] rounded-xl border border-[#C3CCD8]">
                <CheckCircle2 className="w-5 h-5" />
              </div>
            </div>
          </div>

          <div className="rounded-[12px] border border-[#DCE2EA] border-t-4 border-t-[#F68220] bg-[#FFFFFF] p-5">
            <div className="flex items-center justify-between">
              <div>
                <p className="m-0 text-[11px] font-semibold text-[#B4500A] uppercase tracking-[0.12em]">
                  Expired / Unpaid
                </p>
                <div className="text-2xl font-bold text-[#0D2842] mt-1.5 font-mono">
                  {stats.totalUnpaidOrExpired}
                </div>
              </div>
              <div className="p-3 bg-[#FFF4EB] text-[#B4500A] rounded-xl border border-[#F68220]/30">
                <AlertTriangle className="w-5 h-5 text-[#F68220]" />
              </div>
            </div>
          </div>

          <div className="rounded-[12px] border border-[#DCE2EA] border-t-4 border-t-[#0A7BA7] bg-[#FFFFFF] p-5">
            <div className="flex items-center justify-between">
              <div>
                <p className="m-0 text-[11px] font-semibold text-[#4A5B70] uppercase tracking-[0.12em]">
                  Expiring &le; 7d / Total
                </p>
                <div className="text-2xl font-bold text-[#0D2842] mt-1.5 font-mono">
                  {stats.expiringSoon}{" "}
                  <span className="text-sm font-normal text-[#4A5B70]">/ {stats.totalCompanies}</span>
                </div>
              </div>
              <div className="p-3 bg-[#F8FAFC] text-[#0D2842] rounded-xl border border-[#DCE2EA]">
                <Building2 className="w-5 h-5" />
              </div>
            </div>
          </div>
        </div>

        {/* Main Billing Card */}
        <div className="rounded-[12px] border border-[#DCE2EA] bg-[#FFFFFF] overflow-hidden">
          <div className="p-6 border-b border-[#DCE2EA] space-y-5">
            <div>
              <p className="m-0 text-[11px] font-semibold tracking-[0.12em] text-[#0A6A90] uppercase">
                TENANT LEDGER
              </p>
              <h2 className="m-0 mt-1 text-lg font-bold text-[#0D2842]">Company Subscriptions</h2>
              <p className="m-0 mt-1 text-sm text-[#4A5B70]">
                1-month free trial after registration, followed by active billing or expired/unpaid status.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row gap-3.5">
              <div className="relative flex-1">
                <Search className="absolute left-3.5 top-3.5 h-4 w-4 text-[#4A5B70]" />
                <Input
                  placeholder="Search company name..."
                  className="pl-10 h-[44px] rounded-lg border-[#C3CCD8] bg-[#F8FAFC] text-[#0D2842] focus:bg-white w-full"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                />
              </div>

              <div className="relative w-full sm:w-60">
                <Filter className="absolute left-3.5 top-3.5 h-4 w-4 text-[#4A5B70]" />
                <select
                  className="w-full h-[44px] pl-10 pr-8 rounded-lg border border-[#C3CCD8] bg-[#F8FAFC] text-sm focus:outline-none focus:border-[#0A6A90] focus:bg-white appearance-none font-medium text-[#0D2842]"
                  value={statusFilter}
                  onChange={(e) =>
                    setStatusFilter(e.target.value as "all" | BillingState | "expiring")
                  }
                >
                  <option value="all">All Statuses</option>
                  <option value="expiring">Expiring Within 7 Days</option>
                  <option value="trial">1-Month Free Trial</option>
                  <option value="paid">Active (Paid)</option>
                  <option value="expired">Expired / Unpaid</option>
                </select>
              </div>
            </div>
          </div>

          <div>
            {loading ? (
              <div className="flex flex-col items-center justify-center py-14 text-[#4A5B70] px-4">
                <Loader2 className="w-8 h-8 animate-spin mx-auto mb-3 text-[#0A6A90]" />
                <p className="m-0 text-sm font-medium">Loading billing profiles...</p>
              </div>
            ) : filteredCompanies.length === 0 ? (
              <div className="text-center py-14 text-[#4A5B70] px-4">
                <p className="m-0 font-bold text-[#0D2842]">No matching companies</p>
                <p className="m-0 text-sm mt-1">
                  Try adjusting your search or status filter.
                </p>
              </div>
            ) : (
              <>
                <div className="hidden md:block overflow-x-auto">
                  <Table>
                    <TableHeader className="bg-[#F8FAFC] border-b border-[#DCE2EA]">
                      <TableRow>
                        <TableHead className="pl-6 py-3.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#4A5B70] whitespace-nowrap">
                          Company Name
                        </TableHead>
                        <TableHead className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#4A5B70] whitespace-nowrap">
                          Status
                        </TableHead>
                        <TableHead className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#4A5B70] whitespace-nowrap">
                          Valid Until
                        </TableHead>
                        <TableHead className="text-right text-[11px] font-semibold uppercase tracking-[0.12em] text-[#4A5B70] whitespace-nowrap">
                          Amount Paid (KES)
                        </TableHead>
                        <TableHead className="pr-6 text-right text-[11px] font-semibold uppercase tracking-[0.12em] text-[#4A5B70] whitespace-nowrap">
                          Access
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody className="divide-y divide-[#DCE2EA]">
                      {filteredCompanies.map((company) => {
                        const state = getBillingState(company, nowMs);
                        const isExpired = state === "expired";
                        const daysLeft = getDaysRemaining(company.subscription_ends_at, nowMs);
                        const isBusy = busyCompanyId === company.id;

                        return (
                          <TableRow key={company.id} className="hover:bg-[#F8FAFC] transition-colors">
                            <TableCell className="pl-6 py-4 font-semibold text-[#0D2842] whitespace-nowrap">
                              <div className="flex items-center gap-2.5">
                                {isSafeImageUrl(company.logo_url) ? (
                                  <img
                                    src={company.logo_url!}
                                    alt={`${company.name} logo`}
                                    className="w-6 h-6 rounded-lg object-cover border border-[#DCE2EA] bg-white shrink-0"
                                  />
                                ) : (
                                  <div className="w-6 h-6 bg-[#0D2842] rounded-lg flex items-center justify-center text-[#F68220] font-bold text-xs shrink-0">
                                    {company.name?.[0] || "M"}
                                  </div>
                                )}
                                <span className="truncate max-w-[240px]">{company.name}</span>
                                {company.is_locked && (
                                  <Lock className="inline h-3.5 w-3.5 text-[#B4500A] shrink-0" />
                                )}
                              </div>
                            </TableCell>

                            <TableCell className="whitespace-nowrap">
                              <span
                                className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold border ${getBillingBadgeClasses(
                                  state
                                )}`}
                              >
                                {getBillingLabel(state)}
                              </span>
                            </TableCell>

                            <TableCell className="whitespace-nowrap text-sm">
                              {company.subscription_ends_at ? (
                                <div className="flex flex-col">
                                  <span
                                    className={
                                      isExpired
                                        ? "text-[#B4500A] font-semibold"
                                        : "text-[#26384D] font-medium"
                                    }
                                  >
                                    {new Date(company.subscription_ends_at).toLocaleDateString(
                                      "en-GB",
                                      { day: "numeric", month: "short", year: "numeric" }
                                    )}
                                  </span>
                                  {daysLeft !== null && (
                                    <span className="text-[11px] text-[#4A5B70]">
                                      {daysLeft < 0
                                        ? `Expired ${Math.abs(daysLeft)}d ago`
                                        : `${daysLeft}d left`}
                                    </span>
                                  )}
                                </div>
                              ) : (
                                <span className="text-[#4A5B70] italic text-xs">No active period</span>
                              )}
                            </TableCell>

                            <TableCell className="text-right text-sm font-bold font-mono text-[#0A6A90] whitespace-nowrap">
                              {company.amount_paid.toLocaleString()}
                            </TableCell>

                            <TableCell className="pr-6 text-right whitespace-nowrap">
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                disabled={isBusy}
                                onClick={() => void handleToggleLock(company)}
                                className="h-8 px-3 rounded-lg text-xs font-semibold cursor-pointer"
                              >
                                {isBusy ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : company.is_locked ? (
                                  <>
                                    <Unlock className="w-3.5 h-3.5 mr-1.5 text-[#0A6A90]" />
                                    Unlock
                                  </>
                                ) : (
                                  <>
                                    <Lock className="w-3.5 h-3.5 mr-1.5 text-[#B4500A]" />
                                    Lock
                                  </>
                                )}
                              </Button>
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>

                {/* Mobile Stacked Cards */}
                <div className="md:hidden divide-y divide-[#DCE2EA]">
                  {filteredCompanies.map((company) => {
                    const state = getBillingState(company, nowMs);
                    const isExpired = state === "expired";
                    const isBusy = busyCompanyId === company.id;

                    return (
                      <div key={company.id} className="p-4 space-y-3 hover:bg-[#F8FAFC]">
                        <div className="flex justify-between items-start gap-2">
                          <div className="font-semibold text-[#0D2842] flex items-start gap-2">
                            <span className="line-clamp-2">{company.name}</span>
                            {company.is_locked && (
                              <Lock className="inline h-3.5 w-3.5 text-[#B4500A] shrink-0 mt-0.5" />
                            )}
                          </div>
                          <div className="font-bold font-mono text-[#0A6A90] text-right whitespace-nowrap">
                            {company.amount_paid.toLocaleString()}{" "}
                            <span className="text-xs font-medium text-[#4A5B70]">KES</span>
                          </div>
                        </div>

                        <div className="flex flex-wrap justify-between items-center gap-2 text-xs">
                          <span
                            className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${getBillingBadgeClasses(
                              state
                            )}`}
                          >
                            {getBillingLabel(state)}
                          </span>

                          <div className="flex items-center text-[#4A5B70] gap-1.5">
                            <CalendarDays className="w-3.5 h-3.5 shrink-0 text-[#0A6A90]" />
                            {company.subscription_ends_at ? (
                              <span
                                className={
                                  isExpired
                                    ? "text-[#B4500A] font-semibold"
                                    : "text-[#26384D] font-medium"
                                }
                              >
                                {new Date(company.subscription_ends_at).toLocaleDateString(
                                  "en-GB",
                                  { day: "numeric", month: "short", year: "numeric" }
                                )}
                              </span>
                            ) : (
                              <span className="text-[#4A5B70] italic">No active period</span>
                            )}
                          </div>
                        </div>

                        <div className="pt-1">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={isBusy}
                            onClick={() => void handleToggleLock(company)}
                            className="w-full h-9 text-xs font-semibold"
                          >
                            {company.is_locked ? "Unlock Tenant" : "Lock Tenant"}
                          </Button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      <ConfirmDialog
        isOpen={Boolean(pendingLockCompany)}
        title={pendingLockCompany?.is_locked ? "Unlock Tenant" : "Lock Tenant"}
        description={
          pendingLockCompany?.is_locked
            ? `Unlock tenant access for "${pendingLockCompany?.name}"?`
            : `Lock tenant access for "${pendingLockCompany?.name}"? Guards and admins will be blocked.`
        }
        confirmLabel={pendingLockCompany?.is_locked ? "Unlock" : "Lock"}
        cancelLabel="Cancel"
        onConfirm={() => void confirmToggleLock()}
        onClose={() => setPendingLockCompany(null)}
      />
    </div>
  );
}