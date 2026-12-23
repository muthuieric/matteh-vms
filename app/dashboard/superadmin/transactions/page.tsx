"use client";

import { useCallback, useState } from "react";
import { Receipt } from "lucide-react";
import { PAYMENT_STATUS } from "@/app/dashboard/company-admin/billing/_components/payment-status";
import { PageHeader } from "@/components/PageHeader";
import { ActionButton } from "@/components/ui/action-button";
import { controlClass } from "@/components/ui/field";
import { Panel, SearchField, StatusBadge } from "@/components/ui/list-tools";
import { EmptyState, LoadError, SkeletonRows } from "@/components/ui/states";
import { useCompanyActivity } from "@/hooks/useCompanyActivity";
import type { PaymentStatus } from "@/lib/billing/types";
import { requestJson } from "@/lib/request-json";
import { userMessage } from "@/lib/user-message";
import { cn } from "@/lib/utils";

type Transaction = {
  id: string;
  created_at: string;
  amount: number;
  tracking_id: string | null;
  provider_reference: string | null;
  external_reference: string | null;
  status: PaymentStatus;
  companies: { name: string } | null;
};

const referenceOf = (tx: Transaction) =>
  tx.provider_reference || tx.external_reference || tx.tracking_id || "None";

function PaymentBadge({ status }: { status: PaymentStatus }) {
  const known = PAYMENT_STATUS[status];
  if (!known) return <StatusBadge tone="neutral">{status}</StatusBadge>;
  const Icon = known.icon;
  return (
    <StatusBadge tone={known.tone}>
      <Icon aria-hidden="true" /> {known.label}
    </StatusBadge>
  );
}

export default function SuperadminTransactionsPage() {
  const [transactions, setTransactions] = useState<Transaction[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [retrying, setRetrying] = useState(false);
  const [search, setSearch] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");

  const load = useCallback(async () => {
    setRetrying(true);
    try {
      const result = await requestJson<{ transactions: Transaction[] }>(
        "/api/superadmin/transactions",
        "Payments could not be loaded."
      );
      setTransactions(result.transactions);
      setLoadError(null);
    } catch (error) {
      setLoadError(userMessage(error, "Payments could not be loaded."));
    } finally {
      setRetrying(false);
    }
  }, []);
  useCompanyActivity(load);

  const query = search.trim().toLowerCase();
  // Without a time part the browser would read these dates as UTC, not local.
  const start = from ? new Date(`${from}T00:00:00`).getTime() : -Infinity;
  const end = to ? new Date(`${to}T23:59:59.999`).getTime() : Infinity;
  const datesReversed = Boolean(from && to && from > to);
  const filtering = Boolean(query || from || to);

  const shown = (transactions ?? []).filter((tx) => {
    const time = new Date(tx.created_at).getTime();
    return (
      time >= start &&
      time <= end &&
      [tx.companies?.name, tx.tracking_id, tx.provider_reference, tx.external_reference].some(
        (text) => (text ?? "").toLowerCase().includes(query)
      )
    );
  });

  const clear = () => {
    setSearch("");
    setFrom("");
    setTo("");
  };

  return (
    <>
      <PageHeader
        sectionLabel="Platform"
        title="Transactions"
        description="Every M-Pesa payment from every company, newest first."
      />

      {loadError && (
        <LoadError
          title={transactions ? "This list may be out of date" : "Payments are not loaded"}
          message={loadError}
          onRetry={() => void load()}
          retrying={retrying}
        />
      )}

      {(transactions || !loadError) && (
        <Panel
          title="All payments"
          description={
            transactions ? `${shown.length} of ${transactions.length} shown` : undefined
          }
          tools={
            <>
              <SearchField
                id="payment-search"
                label="Search by company or reference"
                value={search}
                onChange={setSearch}
                className="sm:w-72"
              />
              <div className="grid grid-cols-2 gap-3">
                {(
                  [
                    ["payment-from", "From", from, setFrom],
                    ["payment-to", "To", to, setTo],
                  ] as const
                ).map(([id, label, value, onChange]) => (
                  <div key={id} className="flex min-w-0 flex-col gap-1 sm:flex-row sm:items-center sm:gap-2">
                    <label htmlFor={id} className="text-sm font-medium text-[#0D2842]">
                      {label}
                    </label>
                    <input
                      id={id}
                      type="date"
                      value={value}
                      aria-invalid={datesReversed || undefined}
                      onChange={(event) => onChange(event.target.value)}
                      className={cn(controlClass, "h-11 min-w-0 px-2.5 text-sm")}
                    />
                  </div>
                ))}
              </div>
            </>
          }
        >
          {!transactions ? (
            <SkeletonRows label="Loading payments" />
          ) : shown.length === 0 ? (
            <EmptyState
              icon={Receipt}
              title={
                transactions.length === 0
                  ? "No payments yet"
                  : datesReversed
                    ? "The dates are the wrong way round"
                    : "No payment matches"
              }
              description={
                transactions.length === 0
                  ? "Payments appear here as soon as a company starts one."
                  : datesReversed
                    ? "Choose a From date that is before the To date."
                    : "Try another company, reference or date."
              }
              action={
                filtering ? (
                  <ActionButton tone="secondary" onClick={clear}>
                    Clear search and dates
                  </ActionButton>
                ) : undefined
              }
            />
          ) : (
            <ul className="m-0 list-none divide-y divide-[#DCE2EA] p-0">
              {shown.map((tx) => (
                <li
                  key={tx.id}
                  className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 px-4 py-4 sm:px-6"
                >
                  <div className="min-w-0 flex-1 basis-56">
                    <p className="m-0 break-words font-semibold text-[#0D2842]">
                      {tx.companies?.name || "Unknown company"}
                    </p>
                    <p className="m-0 mt-0.5 text-sm text-[#4A5B70]">
                      {new Date(tx.created_at).toLocaleString("en-GB", {
                        day: "numeric",
                        month: "short",
                        year: "numeric",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </p>
                    <p className="m-0 mt-0.5 text-xs text-[#4A5B70]">
                      Reference <span className="break-all font-mono">{referenceOf(tx)}</span>
                    </p>
                  </div>
                  <div className="flex items-center gap-4">
                    <PaymentBadge status={tx.status} />
                    <strong className="whitespace-nowrap text-right tabular-nums text-[#0D2842] sm:min-w-24">
                      KES {Number(tx.amount).toLocaleString()}
                    </strong>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      )}
    </>
  );
}
