"use client";

import { useEffect, useState } from "react";
import { PageHeader } from "@/components/PageHeader";
import AddVisitorModal from "@/components/AddVisitorModal";
import { ConfirmDialog } from "@/components/ui/dialogs";
import { ShieldCheck } from "lucide-react";
import type { GateVisitor } from "@/lib/visitors/types";
import { useGuardDashboard } from "./_hooks/useGuardDashboard";
import { HeaderActions } from "./_components/HeaderActions";
import { TotalTodayCard, PendingCard, CheckedInCard } from "./_components/StatCard";
import { VisitorTable } from "./_components/VisitorTable";
import { QrModal } from "./_components/QrModal";
import { InfoModal } from "./_components/InfoModal";
import { EnlargedPhoto } from "./_components/EnlargedPhoto";
import { ScanPassModal } from "./_components/ScanPassModal";
import { ShortcutsModal } from "./_components/ShortcutsModal";

export default function GuardDashboard() {
  const {
    company,
    isLocked,
    visitors,
    loading,
    guardGateId,
    guardGateName,
    searchTerm,
    setSearchTerm,
    statusFilter,
    setStatusFilter,
    customFields,
    customFieldLabels,
    verifyingId,
    sendingOtpId,
    resendReadyAt,
    otpInput,
    setOtpInput,
    startVerification,
    searchInputRef,
    totalToday,
    checkedInCount,
    pendingCount,
    shortcuts,
    handleLogout,
    handleSendOTP,
    handleVisitorAdded,
    handleConfirmOTP,
    handleCheckInWithoutCode,
    handleDeleteVisitor,
    handleCheckOut,
    handlePrintQr,
    handleCopyLink,
    refreshVisitors,
    idleLock,
    handleUnlock,
  } = useGuardDashboard();

  // Modal state
  const [showAddModal, setShowAddModal] = useState(false);
  const [showScanModal, setShowScanModal] = useState(false);
  const [showQrModal, setShowQrModal] = useState(false);
  const [enlargedPhoto, setEnlargedPhoto] = useState<string | null>(null);
  const [infoModalVisitor, setInfoModalVisitor] = useState<GateVisitor | null>(null);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [removeTarget, setRemoveTarget] = useState<GateVisitor | null>(null);

  // Keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        if (e.key === "Escape") {
          if (showAddModal) setShowAddModal(false);
          if (showQrModal) setShowQrModal(false);
          if (enlargedPhoto) setEnlargedPhoto(null);
          if (infoModalVisitor) setInfoModalVisitor(null);
          if (showShortcuts) setShowShortcuts(false);
          setShowScanModal(false);
        }
        return;
      }

      switch (e.key.toLowerCase()) {
        case "f":
          e.preventDefault();
          searchInputRef.current?.focus();
          break;
        case "n":
          e.preventDefault();
          if (!isLocked) setShowAddModal(true);
          break;
        case "s":
          e.preventDefault();
          if (!isLocked) setShowScanModal(true);
          break;
        case "q":
          e.preventDefault();
          setShowQrModal(true);
          break;
        case "r":
          e.preventDefault();
          void refreshVisitors();
          break;
        case "1":
          e.preventDefault();
          setStatusFilter("all");
          break;
        case "2":
          e.preventDefault();
          setStatusFilter("pending");
          break;
        case "3":
          e.preventDefault();
          setStatusFilter("checked_in");
          break;
        case "?":
          e.preventDefault();
          setShowShortcuts(true);
          break;
        case "escape":
          if (showAddModal) setShowAddModal(false);
          if (showQrModal) setShowQrModal(false);
          if (enlargedPhoto) setEnlargedPhoto(null);
          if (infoModalVisitor) setInfoModalVisitor(null);
          if (showShortcuts) setShowShortcuts(false);
          setShowScanModal(false);
          break;
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [
    showAddModal,
    showQrModal,
    enlargedPhoto,
    infoModalVisitor,
    showShortcuts,
    isLocked,
    searchInputRef,
    setStatusFilter,
    refreshVisitors,
  ]);

  const headerActions = (
    <HeaderActions
      onLogout={handleLogout}
      onShowQr={() => setShowQrModal(true)}
      onScanPass={() => setShowScanModal(true)}
      onAddVisitor={() => setShowAddModal(true)}
      onShowShortcuts={() => setShowShortcuts(true)}
      isLocked={isLocked}
    />
  );

  return (
    <div className="min-h-screen bg-[#F5F7FA] text-[#26384D] overflow-x-hidden">
      {/* Idle auto-lock / re-auth gate for shared guard tablets */}
      {idleLock && (
        <div className="min-h-screen flex items-center justify-center bg-[#0D2842] p-4">
          <div className="max-w-md w-full rounded-[16px] border border-white/15 border-t-4 border-t-[#F68220] bg-[#102A47] text-white p-8 text-center">
            <div className="w-16 h-16 rounded-full bg-[#FFF4EB]/10 border border-[#F68220]/40 flex items-center justify-center mx-auto mb-4">
              <ShieldCheck className="w-8 h-8 text-[#F68220]" />
            </div>
            <p className="m-0 text-[10px] font-semibold tracking-[0.14em] text-[#F68220] uppercase">
              SESSION LOCKED
            </p>
            <h1 className="m-0 mt-1 text-2xl font-bold text-white">Guard session locked</h1>
            <p className="m-0 mt-2 text-sm text-[#C9D3DF] leading-relaxed">
              No activity detected. Re-authenticate to continue operating the gate.
            </p>
            <button
              onClick={handleUnlock}
              className="mt-6 w-full px-4 py-3 rounded-lg bg-[#F68220] text-[#0D2842] font-bold text-sm hover:bg-[#e8873c] transition-colors"
            >
              Re-authenticate
            </button>
          </div>
        </div>
      )}

      {!idleLock && (
        <>
          <PageHeader
            sectionLabel="GATE OPERATIONS"
            title={company?.name ? `${company.name} Gate Dashboard` : "Gate Dashboard"}
            description="Manage live visitor check-ins, OTP verification, and gate activity for your assigned station."
            actions={headerActions}
          />

          <main className="max-w-7xl mx-auto px-6 sm:px-10 py-8 space-y-8">
            {!isLocked && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
                <TotalTodayCard value={totalToday} />
                <PendingCard value={pendingCount} />
                <CheckedInCard value={checkedInCount} />
              </div>
            )}

            <div className="bg-[#FFFFFF] border border-[#DCE2EA] rounded-[12px] overflow-hidden">
              <div className="p-6 sm:p-8 border-b border-[#DCE2EA] flex flex-col gap-4">
                <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 w-full">
                  <div>
                    <p className="m-0 text-[12px] font-semibold tracking-[0.14em] text-[#0A6A90] uppercase">
                      ACTIVE LOG
                    </p>
                    <h2 className="m-0 mt-1 text-xl font-bold text-[#0D2842]">
                      Today&rsquo;s Active Visitors
                    </h2>
                  </div>

                  <div className="flex flex-col sm:flex-row items-center gap-3 w-full md:w-auto">
                    <div className="relative w-full sm:w-64">
                      <span className="absolute left-3 top-3 h-4 w-4 text-[#4A5B70]" />
                      <input
                        ref={searchInputRef}
                        placeholder="Search... (press F)"
                        className="h-[42px] pl-9 w-full rounded-lg border-[#C3CCD8] text-[#0D2842] bg-[#F8FAFC] focus:bg-white"
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                      />
                    </div>

                    <div className="flex w-full sm:w-auto bg-[#F5F7FA] p-1 rounded-lg border border-[#DCE2EA] overflow-x-auto">
                      <button
                        type="button"
                        onClick={() => setStatusFilter("all")}
                        className={`flex-1 sm:flex-none px-4 py-1.5 text-sm font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                          statusFilter === "all"
                            ? "bg-[#0D2842] text-white"
                            : "text-[#4A5B70] hover:text-[#0D2842]"
                        }`}
                      >
                        All
                      </button>
                      <button
                        type="button"
                        onClick={() => setStatusFilter("pending")}
                        className={`flex-1 sm:flex-none px-4 py-1.5 text-sm font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                          statusFilter === "pending"
                            ? "bg-[#F68220] text-[#0D2842] font-semibold"
                            : "text-[#4A5B70] hover:text-[#0D2842]"
                        }`}
                      >
                        Pending
                      </button>
                      <button
                        type="button"
                        onClick={() => setStatusFilter("checked_in")}
                        className={`flex-1 sm:flex-none px-4 py-1.5 text-sm font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                          statusFilter === "checked_in"
                            ? "bg-[#0A6A90] text-white"
                            : "text-[#4A5B70] hover:text-[#0D2842]"
                        }`}
                      >
                        Checked In
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              <div className="p-6 sm:p-8">
                <VisitorTable
                  visitors={visitors}
                  loading={loading}
                  searchTerm={searchTerm}
                  statusFilter={statusFilter}
                  onViewInfo={setInfoModalVisitor}
                  onSendOTP={handleSendOTP}
                  onConfirmOTP={handleConfirmOTP}
                  onCheckOut={handleCheckOut}
                  onEnlargePhoto={setEnlargedPhoto}
                  verifyingId={verifyingId}
                  sendingOtpId={sendingOtpId}
                  resendReadyAt={resendReadyAt}
                  otpInput={otpInput}
                  setOtpInput={setOtpInput}
                  onVerify={startVerification}
                  onCheckInWithoutCode={handleCheckInWithoutCode}
                  onDelete={setRemoveTarget}
                />
              </div>
            </div>
          </main>

          <AddVisitorModal
            isOpen={showAddModal}
            onClose={() => setShowAddModal(false)}
            onCreated={handleVisitorAdded}
            companyId={company?.id || ""}
            requirePhoto={company?.require_photo === true}
            askPhone={company?.ask_phone !== false}
            askId={company?.ask_id !== false}
            askHost={company?.ask_host === true}
            askPurpose={company?.ask_purpose === true}
            askVehicle={company?.ask_vehicle === true}
            customFields={customFields}
            guardGateId={guardGateId}
          />

          {showScanModal && (
            <ScanPassModal
              onClose={() => setShowScanModal(false)}
              onCheckedIn={refreshVisitors}
            />
          )}

          <QrModal
            isOpen={showQrModal}
            companyId={company?.id || ""}
            guardGateId={guardGateId}
            guardGateName={guardGateName}
            onClose={() => setShowQrModal(false)}
            onCopyLink={handleCopyLink}
            onPrintQr={handlePrintQr}
          />

          <InfoModal
            visitor={infoModalVisitor}
            customFieldLabels={customFieldLabels}
            onClose={() => setInfoModalVisitor(null)}
          />

          <ConfirmDialog
            isOpen={removeTarget !== null}
            title="Remove registration"
            description={`${removeTarget?.name ?? "This visitor"} has not entered. The registration will be permanently removed.`}
            confirmLabel="Remove"
            onConfirm={() => {
              if (removeTarget) void handleDeleteVisitor(removeTarget);
              setRemoveTarget(null);
            }}
            onClose={() => setRemoveTarget(null)}
          />

          <EnlargedPhoto photoUrl={enlargedPhoto} onClose={() => setEnlargedPhoto(null)} />

          <ShortcutsModal
            isOpen={showShortcuts}
            shortcuts={shortcuts}
            onClose={() => setShowShortcuts(false)}
          />
        </>
      )}
    </div>
  );
}