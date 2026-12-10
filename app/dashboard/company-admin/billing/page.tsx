"use client";

import { useBilling } from "./_hooks/useBilling";
import { BillingHeader } from "./_components/BillingHeader";
import { BillingStatement } from "./_components/BillingStatement";
import { BillingLedger } from "./_components/BillingLedger";

export default function BillingPage() {
  const {
    loading,
    refreshing,
    visitorCount,
    amountDue,
    periodStart,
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
    totalPaidAllTime,
    filteredTransactions,
  } = useBilling();

  return (
    <div className="min-h-screen bg-[#F5F7FA] text-[#26384D] overflow-x-hidden">
      <BillingHeader
        loading={loading}
        visitorCount={visitorCount}
        periodStart={periodStart}
        totalPaidAllTime={totalPaidAllTime}
        formatDate={formatDate}
      />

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
            <BillingStatement
              amountDue={amountDue}
              visitorCount={visitorCount}
              phoneNumber={phoneNumber}
              isPaying={isPaying}
              setPhoneNumber={setPhoneNumber}
              formatPhoneDisplay={formatPhoneDisplay}
              handlePayment={handlePayment}
            />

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
