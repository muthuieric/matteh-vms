"use client";

import Link from "next/link";
import { actionButtonClass } from "@/components/ui/action-button";
import { SupportPhoneLink } from "@/components/SupportPhoneLink";
import { LoadError, Notice, SkeletonRows } from "@/components/ui/states";
import { BillingHeader } from "./_components/BillingHeader";
import { BillingLedger } from "./_components/BillingLedger";
import { BillingStatement } from "./_components/BillingStatement";
import { useBilling } from "./_hooks/useBilling";

export default function BillingPage() {
  const {
    loading,
    refreshing,
    quote,
    isLocked,
    totalPaid,
    loadError,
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
  } = useBilling();

  return (
    <>
      <BillingHeader quote={quote} totalPaid={totalPaid} formatDate={formatDate} />

      {loadError && (
        <LoadError
          title={quote ? "These figures may be out of date" : "Billing not loaded"}
          message={loadError}
          onRetry={() => void loadBillingData(true)}
          retrying={refreshing}
        />
      )}

      {awaitingPin && (
        <Notice tone="info" title="Now enter your M-Pesa PIN on your phone">
          This page shows the result by itself, usually within a minute. Do not start a second
          payment.
        </Notice>
      )}

      {isLocked && quote?.amount === 0 && (
        <Notice
          tone="info"
          title="Nothing is due, but the account is still locked"
          action={
            <Link
              href="/dashboard/company-admin/support"
              className={actionButtonClass("secondary", "sm")}
            >
              Contact support
            </Link>
          }
        >
          A payment does not open it. A new account may be waiting for approval.
          Call us on <SupportPhoneLink />.
        </Notice>
      )}

      {loading ? (
        <SkeletonRows label="Loading billing" />
      ) : (
        <>
          {quote && (
            <BillingStatement
              quote={quote}
              phoneNumber={phoneNumber}
              isPaying={isPaying}
              setPhoneNumber={setPhoneNumber}
              formatPhoneDisplay={formatPhoneDisplay}
              handlePayment={handlePayment}
            />
          )}
          {quote && (
            <BillingLedger
              transactions={transactions}
              filteredTransactions={filteredTransactions}
              refreshing={refreshing}
              loadBillingData={loadBillingData}
              txFilter={txFilter}
              setTxFilter={setTxFilter}
              txSearch={txSearch}
              setTxSearch={setTxSearch}
              formatDate={formatDate}
              copiedId={copiedId}
              handleCopyRef={handleCopyRef}
              handleCheckStatus={handleCheckStatus}
              checkingRef={checkingRef}
            />
          )}
        </>
      )}
    </>
  );
}
