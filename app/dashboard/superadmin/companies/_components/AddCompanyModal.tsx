"use client";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Loader2, X } from "lucide-react";

interface AddCompanyModalProps {
  isOpen: boolean;
  onClose: () => void;
  newCompanyName: string;
  setNewCompanyName: (value: string) => void;
  planType: "trial_1" | "trial_2" | "basic" | "none";
  setPlanType: (value: "trial_1" | "trial_2" | "basic" | "none") => void;
  isSubmitting: boolean;
  onSubmit: (e: React.FormEvent) => void;
}

export function AddCompanyModal({
  isOpen,
  onClose,
  newCompanyName,
  setNewCompanyName,
  planType,
  setPlanType,
  isSubmitting,
  onSubmit,
}: AddCompanyModalProps) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-[#0D2842]/70 backdrop-blur-xs z-50 flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-[12px] border border-[#DCE2EA] bg-[#FFFFFF] text-[#26384D] shadow-2xl relative overflow-hidden">
        <div className="bg-[#0D2842] text-white px-6 py-5 border-b-4 border-b-[#F68220] relative">
          <button
            type="button"
            onClick={onClose}
            className="absolute top-4 right-4 text-[#C9D3DF] hover:text-white bg-white/10 hover:bg-white/20 rounded-lg p-1.5 transition-colors cursor-pointer"
          >
            <X size={18} />
          </button>
          <p className="m-0 text-[10px] font-semibold tracking-[0.14em] text-[#F68220] uppercase">
            SUPER ADMIN ONBOARDING
          </p>
          <h2 className="m-0 mt-1 text-xl font-bold text-white">Onboard New Company</h2>
        </div>

        <div className="p-6">
          <form onSubmit={onSubmit} className="space-y-4">
            <div>
              <Label className="mb-1.5 block text-[14px] font-medium text-[#0D2842]">
                Company / Building Name <span className="text-[#B4500A]">*</span>
              </Label>
              <Input
                required
                placeholder="e.g. Skyline Towers"
                value={newCompanyName}
                onChange={(e) => setNewCompanyName(e.target.value)}
                className="h-[46px] rounded-lg border-[#C3CCD8] text-[#0D2842] bg-[#F8FAFC] focus:bg-white"
              />
            </div>
            <div>
              <Label className="mb-1.5 block text-[14px] font-medium text-[#0D2842]">
                Initial Subscription Plan
              </Label>
              <select
                value={planType}
                onChange={(e) => setPlanType(e.target.value as "trial_1" | "trial_2" | "basic" | "none")}
                className="w-full border border-[#C3CCD8] rounded-lg h-[46px] px-3 bg-[#F8FAFC] focus:bg-white text-sm text-[#0D2842] focus:border-[#0A6A90] outline-none transition-colors"
              >
                <option value="trial_1">1 Month Free Trial</option>
                <option value="trial_2">2 Months Free Trial</option>
                <option value="basic">Basic Plan (first month active, no payment recorded)</option>
                <option value="none">No Trial (Starts Unpaid &amp; Locked)</option>
              </select>
            </div>
            <div className="pt-3">
              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full h-[50px] rounded-lg bg-[#0D2842] hover:bg-[#0A7BA7] text-white text-[15px] font-semibold border-b-4 border-b-[#F68220] flex items-center justify-center transition-colors cursor-pointer disabled:opacity-50"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-5 h-5 mr-2 animate-spin text-[#F68220]" /> Creating...
                  </>
                ) : (
                  "Create Workspace"
                )}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
