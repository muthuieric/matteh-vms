"use client";

import { useEffect, useState } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Loader2, X } from "lucide-react";

type Gate = {
  id: string;
  name: string;
};

interface EditGuardModalProps {
  isOpen: boolean;
  guardId: string;
  guardName: string;
  guardPhone?: string | null;
  gateId: string;
  gates: Gate[];
  onClose: () => void;
  onSubmit: (id: string, fullName: string, phone: string, gateId: string | null) => void;
  isEditing: boolean;
}

export function EditGuardModal({
  isOpen,
  guardId,
  guardName,
  guardPhone,
  gateId,
  gates,
  onClose,
  onSubmit,
  isEditing,
}: EditGuardModalProps) {
  const [editingData, setEditingData] = useState({
    name: guardName,
    phone: guardPhone || "",
    gateId,
  });

  useEffect(() => {
    setEditingData({
      name: guardName,
      phone: guardPhone || "",
      gateId,
    });
  }, [guardId, guardName, guardPhone, gateId, isOpen]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 bg-[#0D2842]/75 z-50 flex items-center justify-center p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md shadow-2xl relative border border-[#DCE2EA] rounded-[12px] overflow-hidden bg-[#FFFFFF]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="h-1.5 w-full bg-[#0A6A90]" />
        <button
          type="button"
          onClick={onClose}
          className="absolute top-5 right-4 text-[#4A5B70] hover:text-[#0D2842] bg-[#F5F7FA] hover:bg-[#E8EEF4] rounded-lg p-1.5 transition-colors cursor-pointer"
        >
          <X size={18} />
        </button>

        <div className="pt-7 px-7 pb-4 border-b border-[#DCE2EA]">
          <p className="m-0 text-[11px] font-semibold tracking-[0.14em] text-[#0A6A90] uppercase">
            GUARD ASSIGNMENT
          </p>
          <h2 className="m-0 mt-1 text-xl font-bold text-[#0D2842]">Edit Guard Profile</h2>
          <p className="m-0 mt-1 text-sm text-[#4A5B70]">
            Update the guard&apos;s name, phone number, or assigned gate location.
          </p>
        </div>

        <div className="p-7">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              onSubmit(
                guardId,
                editingData.name.trim(),
                editingData.phone.trim(),
                editingData.gateId === "" ? null : editingData.gateId
              );
            }}
            className="space-y-4"
          >
            <div className="space-y-1.5">
              <Label className="text-[14px] font-medium text-[#0D2842]">
                Full Name <span className="text-[#B4500A]">*</span>
              </Label>
              <Input
                required
                value={editingData.name}
                onChange={(e) => setEditingData({ ...editingData, name: e.target.value })}
                className="h-[46px] rounded-lg border-[#C3CCD8] text-[#0D2842] bg-[#F8FAFC] focus:bg-white"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-[14px] font-medium text-[#0D2842]">Phone Number</Label>
              <Input
                type="tel"
                placeholder="e.g. +254 712 345 678"
                value={editingData.phone}
                onChange={(e) => setEditingData({ ...editingData, phone: e.target.value })}
                className="h-[46px] rounded-lg border-[#C3CCD8] text-[#0D2842] bg-[#F8FAFC] focus:bg-white"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-[14px] font-medium text-[#0D2842]">Assigned Gate</Label>
              <select
                className="flex h-[46px] w-full rounded-lg border border-[#C3CCD8] bg-[#F8FAFC] px-3 py-2 text-sm text-[#0D2842] focus:bg-white focus:outline-none focus:border-[#0A6A90]"
                value={editingData.gateId}
                onChange={(e) => setEditingData({ ...editingData, gateId: e.target.value })}
              >
                <option value="">Unassigned (Can access all)</option>
                {gates.map((gate) => (
                  <option key={gate.id} value={gate.id}>
                    {gate.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="pt-3">
              <button
                type="submit"
                disabled={isEditing}
                className="w-full h-[50px] rounded-lg bg-[#0D2842] hover:bg-[#0A7BA7] text-white text-[15px] font-semibold border-b-4 border-b-[#F68220] flex items-center justify-center transition-colors cursor-pointer disabled:opacity-50"
              >
                {isEditing ? (
                  <>
                    <Loader2 className="w-5 h-5 mr-2 animate-spin text-[#F68220]" /> Saving...
                  </>
                ) : (
                  "Save Changes"
                )}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}