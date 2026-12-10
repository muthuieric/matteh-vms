"use client";

import { PageHeader } from "@/components/PageHeader";
import { ConfirmDialog, PromptDialog } from "@/components/ui/dialogs";
import { useCompanies } from "./_hooks/useCompanies";
import { CompanyTable } from "./_components/CompanyTable";
import { AddCompanyModal } from "./_components/AddCompanyModal";
import { CreateAdminModal } from "./_components/CreateAdminModal";
import { VisitorStatsModal } from "./_components/VisitorStatsModal";
import { Plus } from "lucide-react";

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
    showAdminModal,
    setShowAdminModal,
    adminForm,
    setAdminForm,
    isCreatingAdmin,
    showAdminPassword,
    setShowAdminPassword,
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
    openAdminModal,
    handleCreateAdmin,
    viewCompanyVisitors,
    toggleCompanyLock,
    toggleHardLock,
    approveCompany,
    deleteCompany,
    getAccountStatusColor,
    getAccountStatusLabel,
  } = useCompanies();

  return (
    <div className="min-h-screen bg-[#F5F7FA] text-[#26384D] pb-12">
      <PageHeader
        sectionLabel="PLATFORM CONTROL"
        title="Client Companies"
        description="Manage organizations, subscription states, and admin accounts across the platform."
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
          </div>

          <CompanyTable
            companies={companies}
            loading={loading}
            searchTerm={searchTerm}
            onSearchChange={setSearchTerm}
            onApprove={approveCompany}
            onAddAdmin={openAdminModal}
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

      <CreateAdminModal
        isOpen={showAdminModal}
        onClose={() => setShowAdminModal(false)}
        adminForm={adminForm}
        setAdminForm={setAdminForm}
        showAdminPassword={showAdminPassword}
        setShowAdminPassword={setShowAdminPassword}
        isCreatingAdmin={isCreatingAdmin}
        onSubmit={handleCreateAdmin}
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
        confirmLabel="Confirm"
        cancelLabel="Cancel"
        onConfirm={() => {
          if (confirmAction) {
            void confirmAction();
          }
          setConfirmAction(null);
        }}
        onClose={() => {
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
