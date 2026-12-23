"use client";

import { Check, Copy, Receipt, RefreshCw, Search } from "lucide-react";
import { ActionButton } from "@/components/ui/action-button";
import { FilterButtons, Panel, SearchField, StatusBadge } from "@/components/ui/list-tools";
import { EmptyState } from "@/components/ui/states";
import type { BillingTransaction } from "@/lib/billing/types";
import { PAYMENT_STATUS } from "./payment-status";

type TxFilter = "all" | "paid" | "pending";

interface BillingLedgerProps {
  transactions: BillingTransaction[];
  filteredTransactions: BillingTransaction[];
  refreshing: boolean;
  loadBillingData: (isManualRefresh?: boolean) => void;
  txFilter: TxFilter;
  setTxFilter: (value: TxFilter) => void;
  txSearch: string;
  setTxSearch: (value: string) => void;
  formatDate: (date: Date | string) => string;
  copiedId: string | null;
  handleCopyRef: (refText: string) => void;
  handleCheckStatus: (reference: string) => void;
  checkingRef: string | null;
}

export function BillingLedger({
  transactions,
  filteredTransactions,
  refreshing,
  loadBillingData,
  txFilter,
  setTxFilter,
  txSearch,
  setTxSearch,
  formatDate,
  copiedId,
  handleCopyRef,
  handleCheckStatus,
  checkingRef,
}: BillingLedgerProps) {
  return (
    <Panel
      title="Payment history"
      tools={
        <ActionButton
          tone="secondary"
          onClick={() => loadBillingData(true)}
          busy={refreshing}
          busyLabel="Refreshing..."
        >
          <RefreshCw aria-hidden="true" /> Refresh
        </ActionButton>
      }
    >
      {transactions.length === 0 ? (
        <EmptyState
          icon={Receipt}
          title="No payments yet"
          description="Your M-Pesa payments and their receipts appear here."
        />
      ) : (
        <>
          <div className="flex flex-col gap-3 border-b border-[#DCE2EA] px-4 py-3 sm:px-6 md:flex-row md:justify-between">
            <FilterButtons
              label="Show payments"
              options={[
                { value: "all", label: "All" },
                { value: "paid", label: "Paid" },
                { value: "pending", label: "Not paid" },
              ]}
              value={txFilter}
              onChange={setTxFilter}
            />
            <SearchField
              id="payment-search"
              label="Search payments"
              placeholder="Reference, amount or date"
              value={txSearch}
              onChange={setTxSearch}
              className="md:w-72"
            />
          </div>
          {filteredTransactions.length === 0 ? (
            <EmptyState
              icon={Search}
              title="No payment matches"
              action={
                <ActionButton
                  tone="secondary"
                  onClick={() => {
                    setTxFilter("all");
                    setTxSearch("");
                  }}
                >
                  Show all payments
                </ActionButton>
              }
            />
          ) : (
            <ul className="m-0 list-none divide-y divide-[#DCE2EA] p-0">
              {filteredTransactions.map((tx) => {
                const status = PAYMENT_STATUS[tx.status] ?? PAYMENT_STATUS.pending;
                const StatusIcon = status.icon;
                const reference = tx.tracking_id;
                return (
                  <li
                    key={tx.id}
                    className="flex flex-col gap-3 px-4 py-4 sm:px-6 md:flex-row md:items-center md:justify-between"
                  >
                    <div className="min-w-0">
                      <p className="m-0 flex flex-wrap items-center gap-x-3 gap-y-1">
                        <span className="text-base font-bold text-[#0D2842]">
                          KES {Number(tx.amount || 0).toLocaleString()}
                        </span>
                        <StatusBadge tone={status.tone}>
                          <StatusIcon aria-hidden="true" /> {status.label}
                        </StatusBadge>
                      </p>
                      <p className="m-0 mt-1 text-sm text-[#4A5B70]">
                        {formatDate(tx.created_at)},{" "}
                        {new Date(tx.created_at).toLocaleTimeString("en-GB", {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                        {tx.mpesa_receipt_number ? ` · M-Pesa receipt ${tx.mpesa_receipt_number}` : ""}
                      </p>
                      {tx.status !== "paid" && (
                        <p className="m-0 mt-1 text-sm text-[#26384D]">{status.next}</p>
                      )}
                    </div>
                    {reference && (
                      <div className="flex shrink-0 flex-wrap gap-2">
                        {tx.status === "pending" && (
                          <ActionButton
                            onClick={() => handleCheckStatus(reference)}
                            busy={checkingRef === reference}
                            busyLabel="Checking..."
                            disabled={checkingRef !== null}
                          >
                            <RefreshCw aria-hidden="true" /> Check again
                          </ActionButton>
                        )}
                        <ActionButton
                          tone="secondary"
                          onClick={() => handleCopyRef(reference)}
                          title={reference}
                          aria-label={`Copy the reference ${reference}`}
                        >
                          {copiedId === reference ? (
                            <Check aria-hidden="true" />
                          ) : (
                            <Copy aria-hidden="true" />
                          )}
                          <span aria-live="polite">
                            {copiedId === reference ? "Copied" : "Copy reference"}
                          </span>
                        </ActionButton>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}
    </Panel>
  );
}
