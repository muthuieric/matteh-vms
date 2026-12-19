"use client";

import { RefreshCw, Receipt, Check, Copy, Search } from "lucide-react";

interface TransactionRowProps {
  tx: {
    id: string;
    created_at: string;
    amount: number;
    tracking_id: string;
    status: string;
    checkout_request_id?: string;
    external_reference?: string;
  };
  formatDate: (date: Date | string) => string;
  copiedId: string | null;
  handleCopyRef: (refText: string) => void;
  handleCheckStatus: (reference: string) => void;
  checkingRef: string | null;
}

export function TransactionRow({
  tx,
  formatDate,
  copiedId,
  handleCopyRef,
  handleCheckStatus,
  checkingRef,
}: TransactionRowProps) {
  const statusUpper = tx.status?.toUpperCase() || "PENDING";
  let StatusIcon: React.ElementType = RefreshCw;
  let statusColor =
    "text-[#B4500A] bg-[#FFF4EB] border-[#F68220]/30";

  if (
    statusUpper === "COMPLETED" ||
    statusUpper === "SUCCESS" ||
    statusUpper === "PAID"
  ) {
    StatusIcon = Check;
    statusColor =
      "text-[#0A6A90] bg-[#E8EEF4] border-[#0A6A90]/20";
  } else if (
    statusUpper === "FAILED" ||
    statusUpper === "CANCELLED"
  ) {
    StatusIcon = RefreshCw;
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
    <tr key={tx.id} className="hover:bg-[#F5F7FA] transition-colors border-b border-[#DCE2EA]">
      <td className="whitespace-nowrap px-4 sm:px-6 py-3.5 align-middle">
        <div className="font-semibold text-[#0D2842]">
          {formatDate(tx.created_at)}
        </div>
        <div className="text-xs text-[#4A5B70] mt-0.5">
          {new Date(tx.created_at).toLocaleTimeString([], {
            hour: "2-digit",
            minute: "2-digit",
          })}
        </div>
      </td>

      <td className="font-mono text-xs text-[#4A5B70] px-4 sm:px-6 py-3.5 align-middle">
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
      </td>

      <td className="font-bold text-[#0D2842] whitespace-nowrap text-right px-4 sm:px-6 py-3.5 align-middle">
        KES {Number(tx.amount || 0).toLocaleString()}
      </td>

      <td className="text-center px-4 sm:px-6 py-3.5 align-middle">
        <span
          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-semibold uppercase tracking-wider border ${statusColor} whitespace-nowrap`}
        >
          <StatusIcon className="w-3.5 h-3.5" />
          {tx.status || "PENDING"}
        </span>
      </td>

      <td className="text-right px-4 sm:px-6 py-3.5 align-middle">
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
      </td>
    </tr>
  );
}

interface BillingLedgerProps {
  transactions: {
    id: string;
    created_at: string;
    amount: number;
    tracking_id: string;
    status: string;
    checkout_request_id?: string;
    external_reference?: string;
  }[];
  filteredTransactions: {
    id: string;
    created_at: string;
    amount: number;
    tracking_id: string;
    status: string;
    checkout_request_id?: string;
    external_reference?: string;
  }[];
  refreshing: boolean;
  loadBillingData: (isManualRefresh?: boolean) => void;
  txFilter: "all" | "paid" | "pending";
  setTxFilter: (value: "all" | "paid" | "pending") => void;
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
    <div className="w-full">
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
              <table className="w-full min-w-[820px] text-left border-collapse">
                <thead>
                  <tr className="bg-[#F8FAFC]">
                    <th className="font-semibold text-[#0D2842] border-b border-[#DCE2EA] py-4 px-4 sm:px-6">
                      Date &amp; Time
                    </th>
                    <th className="font-semibold text-[#0D2842] border-b border-[#DCE2EA] py-4 px-4 sm:px-6">
                      Reference ID
                    </th>
                    <th className="font-semibold text-[#0D2842] text-right border-b border-[#DCE2EA] py-4 px-4 sm:px-6">
                      Amount
                    </th>
                    <th className="font-semibold text-[#0D2842] text-center border-b border-[#DCE2EA] py-4 px-4 sm:px-6">
                      Status
                    </th>
                    <th className="font-semibold text-[#0D2842] text-right border-b border-[#DCE2EA] py-4 px-4 sm:px-6">
                      Verify
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {filteredTransactions.map((tx) => (
                    <TransactionRow
                      key={tx.id}
                      tx={tx}
                      formatDate={formatDate}
                      copiedId={copiedId}
                      handleCopyRef={handleCopyRef}
                      handleCheckStatus={handleCheckStatus}
                      checkingRef={checkingRef}
                    />
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
