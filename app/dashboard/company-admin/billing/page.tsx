"use client";

import { useBilling } from "./_hooks/useBilling";
import { BillingHeader } from "./_components/BillingHeader";
import { BillingStatement } from "./_components/BillingStatement";
import { BillingLedger } from "./_components/BillingLedger";

export default function BillingPage() {
  const {
    loading,
    refreshing,
    quote,
    totalPaid,
    loadError,
    transactions,
    isPaying,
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
    <div className="min-h-screen bg-[#F5F7FA] text-[#26384D] overflow-x-hidden">
      <BillingHeader
        loading={loading}
        quote={quote}
        totalPaid={totalPaid}
        formatDate={formatDate}
      />

      <main className="max-w-7xl mx-auto px-6 sm:px-10 py-8 sm:py-10">
        {loading ? (
          <div className="space-y-6 animate-pulse">
            <div className="h-[430px] bg-[#E8EEF4] border border-[#DCE2EA] rounded-[12px] w-full" />
            <div className="h-[430px] bg-[#E8EEF4] border border-[#DCE2EA] rounded-[12px] w-full" />
          </div>
        ) : (
          <div className="space-y-6">
            {loadError && (
              <p
                role="alert"
                className="m-0 rounded-[12px] border border-[#F68220]/40 bg-[#FFF4EB] p-4 text-sm font-medium text-[#B4500A]"
              >
                {loadError}
              </p>
            )}
            {quote && <BillingStatement
              quote={quote}
              phoneNumber={phoneNumber}
              isPaying={isPaying}
              setPhoneNumber={setPhoneNumber}
              formatPhoneDisplay={formatPhoneDisplay}
              handlePayment={handlePayment}
            />}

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
          </div>
        )}
      </main>
    </div>
  );
}
