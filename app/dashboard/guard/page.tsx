"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, Clock, RefreshCw, ShieldCheck, UserPlus } from "lucide-react";
import AddVisitorModal from "@/components/AddVisitorModal";
import { PageHeader } from "@/components/PageHeader";
import { ActionButton } from "@/components/ui/action-button";
import { ConfirmDialog } from "@/components/ui/dialogs";
import { FilterButtons, Panel, SearchField } from "@/components/ui/list-tools";
import { Modal } from "@/components/ui/modal";
import { Stat } from "@/components/ui/stat";
import { EmptyState, LoadError, SkeletonRows } from "@/components/ui/states";
import { isDialogOpen } from "@/hooks/useDialogFocus";
import type { GateVisitor } from "@/lib/visitors/types";
import { EnlargedPhoto } from "./_components/EnlargedPhoto";
import { HeaderActions } from "./_components/HeaderActions";
import { InfoModal } from "./_components/InfoModal";
import { MissingDetailsForm } from "./_components/MissingDetailsForm";
import { QrModal } from "./_components/QrModal";
import { ShortcutsModal } from "./_components/ShortcutsModal";
import { VisitorList } from "./_components/VisitorList";
import { useGuardDashboard } from "./_hooks/useGuardDashboard";

const FILTERS = [
  { value: "all", label: "All" },
  { value: "pending", label: "Waiting" },
  { value: "checked_in", label: "Inside" },
] as const;

type OpenWindow = "add" | "qr" | "shortcuts" | null;

export default function GuardDashboard() {
  const {
    company,
    isLocked,
    visitors,
    loading,
    loadError,
    refreshing,
    busyIds,
    guardGateId,
    guardGateName,
    gateLink,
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
    handleSendOTP,
    handleVerify,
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
    missingDetails,
    setMissingDetails,
    handleDetailsSaved,
  } = useGuardDashboard();

  const [openWindow, setOpenWindow] = useState<OpenWindow>(null);
  const closeWindow = () => setOpenWindow(null);
  const [enlargedPhoto, setEnlargedPhoto] = useState<{ url: string; name: string } | null>(null);
  const [infoVisitor, setInfoVisitor] = useState<GateVisitor | null>(null);
  const [removeTarget, setRemoveTarget] = useState<GateVisitor | null>(null);
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => {
    if (idleLock || isLocked) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      // Ctrl+R, Ctrl+F and the like belong to the browser.
      if (event.ctrlKey || event.metaKey || event.altKey || isDialogOpen()) return;
      const target = event.target instanceof HTMLElement ? event.target : null;
      if (target?.closest("input, textarea, select, [contenteditable]")) return;

      const actions: Record<string, () => void> = {
        f: () => searchInputRef.current?.focus(),
        n: () => setOpenWindow("add"),
        q: () => setOpenWindow("qr"),
        r: () => void refreshVisitors(),
        "1": () => setStatusFilter("all"),
        "2": () => setStatusFilter("pending"),
        "3": () => setStatusFilter("checked_in"),
        "?": () => setOpenWindow("shortcuts"),
      };
      const action = actions[event.key.toLowerCase()];
      if (!action) return;
      event.preventDefault();
      action();
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [idleLock, isLocked, searchInputRef, setStatusFilter, refreshVisitors]);

  // A shared gate tablet locks itself when nobody uses it.
  if (idleLock) {
    return (
      <section className="rounded-[16px] border border-[#DCE2EA] border-t-4 border-t-[#F68220] bg-white py-8">
        <h1 className="sr-only">Gate locked</h1>
        <EmptyState
          icon={ShieldCheck}
          title="Locked after 10 minutes without use"
          description="Sign in with your password to go on. Nothing that was saved is lost."
          action={
            <ActionButton
              size="lg"
              autoFocus
              busy={signingOut}
              busyLabel="Opening sign-in..."
              onClick={async () => {
                setSigningOut(true);
                await handleUnlock();
                setSigningOut(false);
              }}
            >
              Sign in again
            </ActionButton>
          }
        />
      </section>
    );
  }

  // The layout explains a locked workspace.
  if (isLocked) return null;

  const listReady = !loading && !(loadError && visitors.length === 0);

  return (
    <>
      <PageHeader
        sectionLabel={guardGateName}
        title={company?.name ? `${company.name} gate` : "Gate"}
        actions={
          <HeaderActions
            onShowQr={() => setOpenWindow("qr")}
            onAddVisitor={() => setOpenWindow("add")}
            onShowShortcuts={() => setOpenWindow("shortcuts")}
          />
        }
      />

      <div className="grid grid-cols-3 gap-2.5 sm:gap-4">
        <Stat label="Today" value={listReady ? totalToday : null} icon={UserPlus} />
        <Stat label="Waiting" value={listReady ? pendingCount : null} icon={Clock} alert />
        <Stat label="Inside" value={listReady ? checkedInCount : null} icon={CheckCircle2} />
      </div>

      {loadError && (
        <LoadError
          title="The visitor list is not up to date"
          message={loadError}
          onRetry={() => void refreshVisitors()}
          retrying={refreshing}
        />
      )}

      <Panel
        title="Waiting and inside"
        tools={
          <>
            <SearchField
              id="visitor-search"
              label="Search visitors"
              placeholder="Name, phone, ID, host, vehicle"
              value={searchTerm}
              onChange={setSearchTerm}
              inputRef={searchInputRef}
              className="sm:w-72"
            />
            <div className="flex gap-2">
              <FilterButtons
                label="Show visitors"
                options={FILTERS}
                value={statusFilter}
                onChange={setStatusFilter}
                className="flex-1"
              />
              <ActionButton
                tone="secondary"
                onClick={() => void refreshVisitors()}
                disabled={refreshing}
                aria-label="Reload the list"
                title="Reload the list (R)"
                className="min-w-12 px-0"
              >
                <RefreshCw className={refreshing ? "animate-spin" : undefined} aria-hidden="true" />
              </ActionButton>
            </div>
          </>
        }
      >
        {loading ? (
          <SkeletonRows label="Loading today's visitors" />
        ) : listReady ? (
          <VisitorList
            visitors={visitors}
            searchTerm={searchTerm}
            statusFilter={statusFilter}
            onClearFilters={() => {
              setSearchTerm("");
              setStatusFilter("all");
            }}
            onAddVisitor={() => setOpenWindow("add")}
            onViewInfo={setInfoVisitor}
            onSendOTP={handleSendOTP}
            onConfirmOTP={handleConfirmOTP}
            onCheckOut={handleCheckOut}
            onEnlargePhoto={setEnlargedPhoto}
            verifyingId={verifyingId}
            sendingOtpId={sendingOtpId}
            busyIds={busyIds}
            resendReadyAt={resendReadyAt}
            otpInput={otpInput}
            setOtpInput={setOtpInput}
            onVerify={handleVerify}
            onCancelVerify={() => startVerification(null)}
            onCheckInWithoutCode={handleCheckInWithoutCode}
            onDelete={setRemoveTarget}
          />
        ) : (
          <p className="m-0 px-4 py-10 text-center text-sm text-[#4A5B70]">
            The list appears here once it has loaded.
          </p>
        )}
      </Panel>

      {openWindow === "add" && (
        <AddVisitorModal
          onClose={closeWindow}
          onCreated={handleVisitorAdded}
          companyId={company?.id ?? null}
          guardGateId={guardGateId}
          rules={{
            requirePhoto: company?.require_photo === true,
            askPhone: company?.ask_phone !== false,
            askId: company?.ask_id !== false,
            askHost: company?.ask_host === true,
            askPurpose: company?.ask_purpose === true,
            askVehicle: company?.ask_vehicle === true,
            customFields,
          }}
        />
      )}
      {missingDetails && company?.id && (
        <Modal
          eyebrow={visitors.find((visitor) => visitor.id === missingDetails.visitorId)?.name}
          title="Details are missing"
          onClose={() => setMissingDetails(null)}
          closeOnBackdrop={false}
        >
          <MissingDetailsForm
            companyId={company.id}
            {...missingDetails}
            submitLabel="Save details"
            onSaved={handleDetailsSaved}
          />
        </Modal>
      )}
      {openWindow === "qr" && gateLink && (
        <QrModal
          link={gateLink}
          gateName={guardGateName}
          onClose={closeWindow}
          onCopyLink={() => void handleCopyLink()}
          onPrintQr={() => void handlePrintQr()}
        />
      )}
      {openWindow === "shortcuts" && <ShortcutsModal onClose={closeWindow} />}
      {infoVisitor && (
        <InfoModal
          visitor={infoVisitor}
          customFieldLabels={customFieldLabels}
          onClose={() => setInfoVisitor(null)}
        />
      )}
      {enlargedPhoto && (
        <EnlargedPhoto photo={enlargedPhoto} onClose={() => setEnlargedPhoto(null)} />
      )}
      <ConfirmDialog
        isOpen={removeTarget !== null}
        title={`Remove ${removeTarget?.name ?? "this visitor"}?`}
        description="They have not entered the building. Their registration is deleted and cannot be brought back."
        confirmLabel="Remove"
        busyLabel="Removing..."
        destructive
        onConfirm={() => (removeTarget ? handleDeleteVisitor(removeTarget) : undefined)}
        onClose={() => setRemoveTarget(null)}
      />
    </>
  );
}
