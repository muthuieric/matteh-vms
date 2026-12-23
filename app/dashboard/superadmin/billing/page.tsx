"use client";

import { useCallback, useMemo, useState } from "react";
import { AlertTriangle, Banknote, CheckCircle2, Clock, CreditCard, Download, Lock, RefreshCw, Unlock } from "lucide-react";
import { CompanyLogo } from "@/components/CompanyLogo";
import { PageHeader } from "@/components/PageHeader";
import { ActionButton } from "@/components/ui/action-button";
import { ConfirmDialog } from "@/components/ui/dialogs";
import { controlClass } from "@/components/ui/field";
import { Panel, SearchField, StatusBadge, type BadgeTone } from "@/components/ui/list-tools";
import { Stat } from "@/components/ui/stat";
import { EmptyState, LoadError, SkeletonRows } from "@/components/ui/states";
import { useAction } from "@/hooks/useAction";
import { useCompanyActivity } from "@/hooks/useCompanyActivity";
import { requestJson } from "@/lib/request-json";
import { userMessage } from "@/lib/user-message";
import { cn } from "@/lib/utils";

type Company = {
  id: string;
  name: string;
  logo_url: string | null;
  subscription_status: "trial" | "paid" | "unpaid";
  amount_paid: number;
  is_locked: boolean;
  hard_locked: boolean;
  created_at?: string | null;
  subscription_ends_at: string | null;
};

type BillingState = "trial" | "paid" | "expired";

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

const BILLING_LABEL: Record<BillingState, { label: string; tone: BadgeTone }> = {
  paid: { label: "Paid", tone: "good" },
  trial: { label: "Free trial", tone: "neutral" },
  expired: { label: "Expired or unpaid", tone: "waiting" },
};

function validity(endsAt: string | null, daysLeft: number | null): string {
  if (!endsAt || daysLeft === null) return "No paid or trial time yet";
  const date = new Date(endsAt).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
  const days = (count: number) => `${count} ${count === 1 ? "day" : "days"}`;
  if (daysLeft < 0) return `Ended ${date}, ${days(-daysLeft)} ago`;
  if (daysLeft === 0) return `Ended ${date}`;
  return `Active until ${date}, ${days(daysLeft)} left`;
}

function escapeCsvCell(value: string | number | boolean): string {
  const str = String(value ?? "");
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str; // Mitigate CSV formula injection
  return `"${safe.replace(/"/g, '""')}"`;
}

export default function SuperadminBillingPage() {
  const { busy, run } = useAction();
  const [companies, setCompanies] = useState<Company[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | BillingState | "expiring">("all");
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [asking, setAsking] = useState<Company | null>(null);

  const load = useCallback(async () => {
    setRefreshing(true);
    try {
      const { companies: data } = await requestJson<{ companies: Company[] }>(
        "/api/superadmin/companies",
        "Billing records could not be loaded."
      );
      const formatted: Company[] = data.map((raw) => {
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
          hard_locked: Boolean(raw.hard_locked),
          created_at: raw.created_at ?? null,
          subscription_ends_at: raw.subscription_ends_at ?? null,
        };
      });
      setNowMs(Date.now());
      setCompanies(formatted);
      setLoadError(null);
    } catch (error) {
      setLoadError(userMessage(error, "Billing records could not be loaded."));
    } finally {
      setRefreshing(false);
    }
  }, []);
  useCompanyActivity(load);

  const setLock = (company: Company, locked: boolean) =>
    run(
      company.id,
      async () => {
        await requestJson(
          `/api/superadmin/companies/${company.id}/lock`,
          "The lock was not changed.",
          { method: "PATCH", body: { is_locked: locked } }
        );
        setCompanies(
          (current) =>
            current?.map((c) => (c.id === company.id ? { ...c, is_locked: locked } : c)) ?? null
        );
      },
      {
        success: `${company.name} ${locked ? "soft locked" : "unlocked"}`,
        failure: `${company.name} not ${locked ? "soft locked" : "unlocked"}`,
      }
    );

  const stats = useMemo(() => {
    let totalRevenue = 0;
    let totalPaid = 0;
    let totalUnpaidOrExpired = 0;
    let expiringSoon = 0;

    for (const c of companies ?? []) {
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
      totalCompanies: (companies ?? []).length,
    };
  }, [companies, nowMs]);

  const filteredCompanies = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return (companies ?? []).filter((company) => {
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
      escapeCsvCell(BILLING_LABEL[getBillingState(c, nowMs)].label),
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

  const known = companies !== null;

  return (
    <>
      <PageHeader
        sectionLabel="Platform"
        title="Billing"
        description="Who has paid, whose time runs out soon, and who is locked."
        actions={
          <>
            <ActionButton
              tone="onDark"
              onClick={() => void load()}
              busy={refreshing}
              busyLabel="Refreshing..."
            >
              <RefreshCw aria-hidden="true" /> Refresh
            </ActionButton>
            <ActionButton
              tone="accent"
              onClick={handleExportCsv}
              disabled={filteredCompanies.length === 0}
            >
              <Download aria-hidden="true" /> Export CSV
            </ActionButton>
          </>
        }
      />

      {loadError && (
        <LoadError
          title={known ? "These figures may be out of date" : "Billing records are not loaded"}
          message={loadError}
          onRetry={() => void load()}
          retrying={refreshing}
        />
      )}

      <section aria-label="Totals" className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <Stat
          label="Paid by these companies"
          value={known ? `KES ${stats.totalRevenue.toLocaleString()}` : null}
          icon={Banknote}
        />
        <Stat
          label="Paid"
          value={known ? stats.totalPaid : null}
          note={known ? `of ${stats.totalCompanies} companies` : undefined}
          icon={CheckCircle2}
        />
        <Stat
          label="Expired or unpaid"
          value={known ? stats.totalUnpaidOrExpired : null}
          icon={AlertTriangle}
          alert={stats.totalUnpaidOrExpired > 0}
        />
        <Stat
          label="Ends within 7 days"
          value={known ? stats.expiringSoon : null}
          icon={Clock}
          alert={stats.expiringSoon > 0}
        />
      </section>

      {(known || !loadError) && (
        <Panel
          title="Subscriptions"
          description={known ? `${filteredCompanies.length} of ${stats.totalCompanies} shown` : undefined}
          tools={
            <>
              <SearchField
                id="billing-search"
                label="Search by company"
                value={searchTerm}
                onChange={setSearchTerm}
                className="sm:w-64"
              />
              <div>
                <label htmlFor="billing-status" className="sr-only">
                  Show companies by status
                </label>
                <select
                  id="billing-status"
                  value={statusFilter}
                  onChange={(event) => setStatusFilter(event.target.value as typeof statusFilter)}
                  className={cn(controlClass, "h-11 text-sm sm:w-52")}
                >
                  <option value="all">Every status</option>
                  <option value="expiring">Ends within 7 days</option>
                  <option value="trial">Free trial</option>
                  <option value="paid">Paid</option>
                  <option value="expired">Expired or unpaid</option>
                </select>
              </div>
            </>
          }
        >
          {!known ? (
            <SkeletonRows label="Loading billing records" />
          ) : filteredCompanies.length === 0 ? (
            <EmptyState
              icon={CreditCard}
              title={stats.totalCompanies === 0 ? "No companies yet" : "No company matches"}
              description={
                stats.totalCompanies === 0
                  ? "Companies appear here once they are added."
                  : "Try another name or status."
              }
            />
          ) : (
            <ul className="m-0 list-none divide-y divide-[#DCE2EA] p-0">
              {filteredCompanies.map((company) => {
                const state = getBillingState(company, nowMs);
                const daysLeft = getDaysRemaining(company.subscription_ends_at, nowMs);
                return (
                  <li
                    key={company.id}
                    className="flex flex-col gap-3 px-4 py-4 sm:px-6 md:flex-row md:items-center md:justify-between"
                  >
                    <div className="flex min-w-0 items-start gap-3">
                      <CompanyLogo src={company.logo_url} name={company.name} size={40} />
                      <div className="min-w-0 text-sm text-[#4A5B70]">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="m-0 min-w-0 break-words text-base font-bold text-[#0D2842]">
                            {company.name}
                          </h3>
                          <StatusBadge tone={BILLING_LABEL[state].tone}>
                            {BILLING_LABEL[state].label}
                          </StatusBadge>
                          {(company.is_locked || company.hard_locked) && (
                            <StatusBadge tone="bad">
                              <Lock aria-hidden="true" />
                              {company.hard_locked ? "Hard locked" : "Soft locked"}
                            </StatusBadge>
                          )}
                        </div>
                        <p className="m-0 mt-1">
                          {validity(company.subscription_ends_at, daysLeft)}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center justify-between gap-4 md:justify-end">
                      <p className="m-0 whitespace-nowrap text-sm text-[#4A5B70] md:text-right">
                        Paid to date{" "}
                        <strong className="block text-base tabular-nums text-[#0D2842]">
                          KES {company.amount_paid.toLocaleString()}
                        </strong>
                      </p>
                      <ActionButton
                        tone={company.is_locked ? "secondary" : "dangerOutline"}
                        size="sm"
                        className="min-w-28"
                        aria-label={`${company.is_locked ? "Unlock" : "Soft lock"} ${company.name}`}
                        disabled={busy !== null}
                        busy={busy === company.id}
                        busyLabel="Saving..."
                        onClick={() => setAsking(company)}
                      >
                        {company.is_locked ? (
                          <>
                            <Unlock aria-hidden="true" /> Unlock
                          </>
                        ) : (
                          <>
                            <Lock aria-hidden="true" /> Soft lock
                          </>
                        )}
                      </ActionButton>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Panel>
      )}

      <ConfirmDialog
        isOpen={asking !== null}
        title={`${asking?.is_locked ? "Unlock" : "Soft lock"} ${asking?.name}?`}
        description={
          !asking?.is_locked
            ? "Guards keep working at its gates. Its administrators can only open Billing, Support, Building Rules and Departments, until you unlock it or the company pays its bill."
            : asking.hard_locked
              ? "This company is also hard locked. It stays blocked until you remove the hard lock on the Companies page."
              : "Its administrators and guards can work again."
        }
        confirmLabel={asking?.is_locked ? "Unlock company" : "Soft lock company"}
        busyLabel={asking?.is_locked ? "Unlocking..." : "Locking..."}
        destructive={!asking?.is_locked}
        onConfirm={() => {
          if (asking) return setLock(asking, !asking.is_locked);
        }}
        onClose={() => setAsking(null)}
      />
    </>
  );
}
