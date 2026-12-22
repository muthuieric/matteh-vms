"use client";

import { useState } from "react";
import { Shield, Plus } from "lucide-react";
import { ConfirmDialog } from "@/components/ui/dialogs";
import { useGuards } from "./_hooks/useGuards";
import { GateSection } from "./_components/GateSection";
import { GuardTableSection } from "./_components/GuardTableSection";
import { AddGuardModal } from "./_components/AddGuardModal";
import { EditGuardModal } from "./_components/EditGuardModal";
import { ChangePasswordModal } from "./_components/ChangePasswordModal";

export default function ManageGuards() {
  const {
    companyId,
    guards,
    gates,
    loading,
    confirmState,
    setConfirmState,
    handleCreateGate,
    handleUpdateGate,
    handleDeleteGate,
    handleCreateGuard,
    handleUpdateGuard,
    handleDeleteGuard,
    handleChangePassword,
    getGateName,
  } = useGuards();

  // Modal state
  const [showModal, setShowModal] = useState(false);
  const [showEditGuardModal, setShowEditGuardModal] = useState(false);
  const [showPasswordModal, setShowPasswordModal] = useState(false);

  // Edit guard form state
  const [editingGuardData, setEditingGuardData] = useState({
    id: "",
    name: "",
    phone: "",
    gateId: "",
  });

  // Change password form state
  const [passwordGuard, setPasswordGuardData] = useState({ id: "", name: "" });

  // Gate form state (derived from hook)
  const [newGateName, setNewGateName] = useState("");
  const [editingGateId, setEditingGateId] = useState<string | null>(null);
  const [editingGateName, setEditingGateName] = useState("");

  const openEditGuardModal = (guard: {
    id: string;
    full_name: string;
    phone?: string | null;
    gate_id: string | null;
  }) => {
    setEditingGuardData({
      id: guard.id,
      name: guard.full_name,
      phone: guard.phone || "",
      gateId: guard.gate_id || "",
    });
    setShowEditGuardModal(true);
  };

  const openPasswordModal = (guard: { id: string; full_name: string }) => {
    setPasswordGuardData({ id: guard.id, name: guard.full_name });
    setShowPasswordModal(true);
  };

  if (!companyId && !loading) {
    return (
      <div className="min-h-screen bg-[#0D2842] p-6 md:p-10 flex items-center justify-center">
        <div className="bg-[#102A47] text-white p-8 rounded-[12px] border border-[#0A7BA7]/40 flex flex-col items-center max-w-md text-center shadow-2xl">
          <div className="w-12 h-12 rounded-lg bg-[#FFF4EB] text-[#B4500A] flex items-center justify-center mb-3">
            <Shield className="w-6 h-6 text-[#F68220]" />
          </div>
          <p className="text-[11px] font-semibold tracking-[0.14em] text-[#F68220] uppercase">
            Session Notice
          </p>
          <h2 className="font-bold text-lg text-white mt-1">Profile Error</h2>
          <p className="text-sm text-[#C9D3DF] mt-1.5">
            Could not verify your building manager profile. Please try logging out and back in.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F5F7FA] text-[#26384D] pb-16 overflow-x-hidden">
      <header className="relative bg-[#0D2842] text-white border-b border-white/10 overflow-hidden">
        <div
          className="pointer-events-none absolute right-0 bottom-0 w-0 h-0 border-solid border-transparent border-[#0A7BA7]/40"
          style={{ borderWidth: "0 0 120px 120px" }}
          aria-hidden="true"
        />

        <div className="relative z-10 max-w-6xl mx-auto px-6 sm:px-8 py-8">
          <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-5">
            <div className="flex flex-col gap-2.5">
              <div className="flex items-center gap-3">
                <span className="px-2.5 py-1 rounded border border-white/25 bg-white/10 text-[11px] font-semibold tracking-[0.14em] text-[#F68220] uppercase">
                  MATTEH VMS
                </span>
                <span className="w-8 h-[3px] bg-[#F68220]" />
                <span className="text-xs tracking-[0.14em] text-[#B8C4D2] uppercase">
                  Access &amp; Gate Roster
                </span>
              </div>
              <h1 className="m-0 text-2xl sm:text-3xl font-bold tracking-[-0.01em] text-white">
                Security Team
              </h1>
              <p className="m-0 text-sm text-[#C9D3DF]">
                Manage building entry gates and security guard login accounts.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 self-start sm:self-auto">
              <div className="hidden md:flex items-center gap-2 rounded-lg bg-[#102A47] border border-[#0A7BA7]/35 px-3.5 py-2.5 text-xs font-semibold text-[#C9D3DF]">
                <Shield className="w-4 h-4 text-[#F68220]" />
                <span>
                  <strong className="text-white">{guards.length}</strong> Guards &middot;{" "}
                  <strong className="text-white">{gates.length}</strong> Gates
                </span>
              </div>

              <button
                type="button"
                onClick={() => setShowModal(true)}
                className="inline-flex items-center justify-center h-11 px-5 rounded-lg bg-[#0D2842] hover:bg-[#0A7BA7] text-white text-sm font-semibold border border-white/20 border-b-4 border-b-[#F68220] transition-colors cursor-pointer"
              >
                <Plus className="mr-2 h-4 w-4 text-[#F68220]" /> Add New Guard
              </button>
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-6 sm:px-8 py-8 space-y-6 md:space-y-8">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-start">
          <GateSection
            gates={gates}
            isCreatingGate={false}
            isUpdatingGate={false}
            newGateName={newGateName}
            editingGateId={editingGateId}
            editingGateName={editingGateName}
            onCreateGate={handleCreateGate}
            onUpdateGate={handleUpdateGate}
            onDeleteGate={handleDeleteGate}
            onSetNewGateName={setNewGateName}
            onSetEditingGate={setEditingGateId}
            onSetEditingGateName={setEditingGateName}
          />

          <div className="md:col-span-2">
            <GuardTableSection
              guards={guards}
              loading={loading}
              onEditGuard={openEditGuardModal}
              onPasswordGuard={openPasswordModal}
              onDeleteGuard={handleDeleteGuard}
              getGateName={getGateName}
            />
          </div>
        </div>
      </main>

      <AddGuardModal
        isOpen={showModal}
        gates={gates}
        onClose={() => setShowModal(false)}
        onSubmit={handleCreateGuard}
        isSubmitting={false}
        companyId={companyId}
      />

      <EditGuardModal
        key={`${editingGuardData.id}-${showEditGuardModal}`}
        isOpen={showEditGuardModal}
        guardId={editingGuardData.id}
        guardName={editingGuardData.name}
        guardPhone={editingGuardData.phone}
        gateId={editingGuardData.gateId}
        gates={gates}
        onClose={() => setShowEditGuardModal(false)}
        onSubmit={handleUpdateGuard}
        isEditing={false}
      />

      <ChangePasswordModal
        isOpen={showPasswordModal}
        guardId={passwordGuard.id}
        guardName={passwordGuard.name}
        onClose={() => setShowPasswordModal(false)}
        onSubmit={handleChangePassword}
        isChangingPassword={false}
      />

      <ConfirmDialog
        isOpen={Boolean(confirmState)}
        title={confirmState?.title || "Confirm"}
        description={confirmState?.description || ""}
        confirmLabel={confirmState?.confirmLabel || "Confirm"}
        cancelLabel="Cancel"
        onConfirm={() => {
          const action = confirmState?.onConfirm;
          setConfirmState(null);
          if (action) void action();
        }}
        onClose={() => setConfirmState(null)}
      />
    </div>
  );
}
