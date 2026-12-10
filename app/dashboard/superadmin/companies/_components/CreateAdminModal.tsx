"use client";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Loader2, Eye, EyeOff, X } from "lucide-react";

interface CreateAdminModalProps {
  isOpen: boolean;
  onClose: () => void;
  adminForm: { fullName: string; email: string; password: string };
  setAdminForm: (v: { fullName: string; email: string; password: string }) => void;
  showAdminPassword: boolean;
  setShowAdminPassword: (value: boolean) => void;
  isCreatingAdmin: boolean;
  onSubmit: (e: React.FormEvent) => void;
}

export function CreateAdminModal({
  isOpen,
  onClose,
  adminForm,
  setAdminForm,
  showAdminPassword,
  setShowAdminPassword,
  isCreatingAdmin,
  onSubmit,
}: CreateAdminModalProps) {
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
            ACCESS PROVISIONING
          </p>
          <h2 className="m-0 mt-1 text-xl font-bold text-white">Create Company Admin</h2>
          <p className="m-0 mt-1 text-xs text-[#C9D3DF]">
            Generate credentials for the Building Manager.
          </p>
        </div>

        <div className="p-6">
          <form onSubmit={onSubmit} className="space-y-4">
            <div>
              <Label className="mb-1.5 block text-[14px] font-medium text-[#0D2842]">
                Admin Full Name <span className="text-[#B4500A]">*</span>
              </Label>
              <Input
                required
                placeholder="e.g. Jane Doe"
                value={adminForm.fullName}
                onChange={(e) => setAdminForm({ ...adminForm, fullName: e.target.value })}
                className="h-[46px] rounded-lg border-[#C3CCD8] text-[#0D2842] bg-[#F8FAFC] focus:bg-white"
              />
            </div>
            <div>
              <Label className="mb-1.5 block text-[14px] font-medium text-[#0D2842]">
                Email Address <span className="text-[#B4500A]">*</span>
              </Label>
              <Input
                required
                type="email"
                placeholder="manager@building.com"
                value={adminForm.email}
                onChange={(e) => setAdminForm({ ...adminForm, email: e.target.value })}
                className="h-[46px] rounded-lg border-[#C3CCD8] text-[#0D2842] bg-[#F8FAFC] focus:bg-white"
              />
            </div>
            <div>
              <Label className="mb-1.5 block text-[14px] font-medium text-[#0D2842]">
                Initial Password <span className="text-[#B4500A]">*</span>
              </Label>
              <div className="relative">
                <Input
                  required
                  type={showAdminPassword ? "text" : "password"}
                  placeholder="Min 6 characters"
                  minLength={6}
                  value={adminForm.password}
                  onChange={(e) => setAdminForm({ ...adminForm, password: e.target.value })}
                  className="h-[46px] rounded-lg border-[#C3CCD8] text-[#0D2842] bg-[#F8FAFC] focus:bg-white pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowAdminPassword(!showAdminPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#4A5B70] hover:text-[#0D2842] transition-colors cursor-pointer"
                  aria-label={showAdminPassword ? "Hide password" : "Show password"}
                >
                  {showAdminPassword ? (
                    <EyeOff className="w-5 h-5" />
                  ) : (
                    <Eye className="w-5 h-5" />
                  )}
                </button>
              </div>
            </div>
            <div className="pt-3">
              <button
                type="submit"
                disabled={isCreatingAdmin}
                className="w-full h-[50px] rounded-lg bg-[#0D2842] hover:bg-[#0A7BA7] text-white text-[15px] font-semibold border-b-4 border-b-[#F68220] flex items-center justify-center transition-colors cursor-pointer disabled:opacity-50"
              >
                {isCreatingAdmin ? (
                  <>
                    <Loader2 className="w-5 h-5 mr-2 animate-spin text-[#F68220]" /> Creating...
                  </>
                ) : (
                  "Create Admin Account"
                )}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
