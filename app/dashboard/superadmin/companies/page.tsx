"use client";

import { useMemo, useState } from "react";
import { PageHeader } from "@/components/PageHeader";
import { ConfirmDialog, PromptDialog } from "@/components/ui/dialogs";
import { useCompanies } from "./_hooks/useCompanies";
import { CompanyTable } from "./_components/CompanyTable";
import { AddCompanyModal } from "./_components/AddCompanyModal";
import { VisitorStatsModal } from "./_components/VisitorStatsModal";
import { Plus } from "lucide-react";

type StatusFilter = "all" | "active" | "pending" | "locked" | "hard_locked";

export default function ManageCompaniesPage() {
  const {
    companies,
    loading,
    searchTerm,
    setSearchTerm,
    showAddModal,
    setShowAddModal,
    newCompanyName,
    setNewCompanyName,
    planType,
    setPlanType,
    isSubmitting,
    showVisitorsModal,
    setShowVisitorsModal,
    visitorStats,
    loadingVisitors,
    viewingCompanyName,
    showConfirmDialog,
    setShowConfirmDialog,
    showPromptDialog,
    setShowPromptDialog,
    confirmTitle,
    confirmDescription,
    confirmAction,
    setConfirmAction,
    promptTitle,
    promptLabel,
    promptPlaceholder,
    promptAction,
    setPromptAction,
    handleCreateCompany,
    viewCompanyVisitors,
    toggleCompanyLock,
    toggleHardLock,
    approveCompany,
    deleteCompany,
    getAccountStatusColor,
    getAccountStatusLabel,
  } = useCompanies();

  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [isConfirming, setIsConfirming] = useState(false);

  const filteredCompanies = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();

    return companies.filter((company) => {
      const record = company as unknown as Record<string, unknown>;
      const name = String(record.name ?? "").toLowerCase();
      const email = String(record.email ?? record.contact_email ?? "").toLowerCase();
      const isHardLocked = Boolean(record.is_hard_locked ?? record.hard_locked);
      const isLocked = Boolean(record.is_locked ?? record.locked);
      const isApproved =
        record.is_approved === undefined ? true : Boolean(record.is_approved);

      const matchesSearch = !q || name.includes(q) || email.includes(q);

      let matchesStatus = true;
      if (statusFilter === "hard_locked") matchesStatus = isHardLocked;
      else if (statusFilter === "locked") matchesStatus = !isHardLocked && isLocked;
      else if (statusFilter === "pending") matchesStatus = !isApproved;
      else if (statusFilter === "active")
        matchesStatus = isApproved && !isLocked && !isHardLocked;

      return matchesSearch && matchesStatus;
    });
  }, [companies, searchTerm, statusFilter]);

  const handleConfirmOnce = async () => {
    if (isConfirming || !confirmAction) return;
    const actionToRun = confirmAction;
    setIsConfirming(true);
    setConfirmAction(null);
    try {
      await actionToRun();
    } finally {
      setIsConfirming(false);
      setShowConfirmDialog(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F5F7FA] text-[#26384D] pb-12">
      <PageHeader
        sectionLabel="PLATFORM CONTROL"
        title="Client Companies"
        description="Manage organizations, subscription states, and accounts across the platform."
        actions={
          <button
            type="button"
            onClick={() => setShowAddModal(true)}
            className="inline-flex h-[44px] items-center justify-center rounded-lg bg-[#102A47] hover:bg-[#0A7BA7] px-5 text-sm font-semibold text-white border border-white/20 border-b-4 border-b-[#F68220] transition-colors cursor-pointer whitespace-nowrap"
          >
            <Plus className="mr-2 h-4 w-4 text-[#F68220]" /> New Company
          </button>
        }
      />

      <div className="mx-auto max-w-7xl px-4 md:px-6 lg:px-10 mt-6 md:mt-8 space-y-6 md:space-y-8">
        <div className="rounded-[12px] border border-[#DCE2EA] bg-[#FFFFFF] overflow-hidden">
          <div className="p-6 border-b border-[#DCE2EA] space-y-5">
            <div>
              <p className="m-0 text-[11px] font-semibold tracking-[0.12em] text-[#0A6A90] uppercase">
                ORGANIZATIONS
              </p>
              <h2 className="m-0 mt-1 text-lg font-bold text-[#0D2842]">
                Registered Buildings / Companies
              </h2>
              <p className="m-0 mt-1 text-sm text-[#4A5B70]">
                All organizations currently onboarded on the platform.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {(
                [
                  ["all", "All"],
                  ["active", "Active"],
                  ["pending", "Pending Approval"],
                  ["locked", "Locked"],
                  ["hard_locked", "Hard Locked"],
                ] as const
              ).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setStatusFilter(value)}
                  className={`h-8 px-3.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer border ${
                    statusFilter === value
                      ? "bg-[#0D2842] text-white border-[#0D2842]"
                      : "bg-[#F8FAFC] text-[#4A5B70] border-[#DCE2EA] hover:text-[#0D2842] hover:bg-[#E8EEF4]"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <CompanyTable
            companies={filteredCompanies}
            loading={loading}
            searchTerm={searchTerm}
            onSearchChange={setSearchTerm}
            onApprove={approveCompany}
            onViewVisitors={viewCompanyVisitors}
            onToggleLock={toggleCompanyLock}
            onToggleHardLock={toggleHardLock}
            onDelete={deleteCompany}
            getAccountStatusColor={getAccountStatusColor}
            getAccountStatusLabel={getAccountStatusLabel}
          />
        </div>
      </div>

      <AddCompanyModal
        isOpen={showAddModal}
        onClose={() => setShowAddModal(false)}
        newCompanyName={newCompanyName}
        setNewCompanyName={setNewCompanyName}
        planType={planType}
        setPlanType={setPlanType}
        isSubmitting={isSubmitting}
        onSubmit={handleCreateCompany}
      />

      <VisitorStatsModal
        isOpen={showVisitorsModal}
        onClose={() => setShowVisitorsModal(false)}
        viewingCompanyName={viewingCompanyName}
        visitorStats={visitorStats}
        loadingVisitors={loadingVisitors}
      />

      <ConfirmDialog
        isOpen={showConfirmDialog}
        title={confirmTitle}
        description={confirmDescription}
        confirmLabel={isConfirming ? "Confirming..." : "Confirm"}
        cancelLabel="Cancel"
        onConfirm={() => {
          void handleConfirmOnce();
        }}
        onClose={() => {
          if (isConfirming) return;
          setShowConfirmDialog(false);
          setConfirmAction(null);
        }}
      />

      <PromptDialog
        isOpen={showPromptDialog}
        title={promptTitle}
        label={promptLabel}
        placeholder={promptPlaceholder}
        onConfirm={(value) => {
          if (promptAction) {
            void promptAction(value);
          }
          setPromptAction(null);
        }}
        onClose={() => {
          setShowPromptDialog(false);
          setPromptAction(null);
        }}
      />
    </div>
  );
}