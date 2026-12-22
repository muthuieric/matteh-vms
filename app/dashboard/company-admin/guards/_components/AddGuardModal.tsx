"use client";

import { useState } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Loader2, Eye, EyeOff, X, Check, Circle } from "lucide-react";
import { PASSWORD_RULES, validatePassword } from "@/lib/password";

type Gate = {
  id: string;
  name: string;
};

interface AddGuardModalProps {
  isOpen: boolean;
  gates: Gate[];
  onClose: () => void;
  onSubmit: (data: {
    fullName: string;
    email: string;
    phone: string;
    password: string;
    companyId: string | null;
    gateId: string | null;
  }) => void;
  isSubmitting: boolean;
  companyId: string | null;
}

export function AddGuardModal({
  isOpen,
  gates,
  onClose,
  onSubmit,
  isSubmitting,
  companyId,
}: AddGuardModalProps) {
  const [newGuard, setNewGuard] = useState({
    name: "",
    email: "",
    phone: "",
    password: "",
    gateId: "",
  });
  const [showCreatePassword, setShowCreatePassword] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);

  if (!isOpen) return null;

  const passwordCheck = validatePassword(newGuard.password);

  return (
    <div
      className="fixed inset-0 bg-[#0D2842]/75 z-50 flex items-center justify-center p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md shadow-2xl relative border border-[#DCE2EA] rounded-[12px] overflow-hidden bg-[#FFFFFF] max-h-[92vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="h-1.5 w-full bg-[#F68220]" />
        <button
          type="button"
          onClick={onClose}
          className="absolute top-5 right-4 text-[#4A5B70] hover:text-[#0D2842] bg-[#F5F7FA] hover:bg-[#E8EEF4] rounded-lg p-1.5 transition-colors cursor-pointer"
        >
          <X size={18} />
        </button>

        <div className="pt-7 px-7 pb-4 border-b border-[#DCE2EA]">
          <p className="m-0 text-[11px] font-semibold tracking-[0.14em] text-[#0A6A90] uppercase">
            SECURITY CREDENTIALS
          </p>
          <h2 className="m-0 mt-1 text-xl font-bold text-[#0D2842]">Create Guard Account</h2>
          <p className="m-0 mt-1 text-sm text-[#4A5B70]">
            Guards use these credentials to sign in to the gate tablet.
          </p>
        </div>

        <div className="p-7">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const check = validatePassword(newGuard.password);
              if (!check.valid) {
                setPasswordError(check.error);
                return;
              }
              setPasswordError(null);
              onSubmit({
                fullName: newGuard.name.trim(),
                email: newGuard.email.trim(),
                phone: newGuard.phone.trim(),
                password: newGuard.password,
                companyId,
                gateId: newGuard.gateId === "" ? null : newGuard.gateId,
              });
            }}
            className="space-y-4"
          >
            <div className="space-y-1.5">
              <Label className="text-[14px] font-medium text-[#0D2842]">
                Full Name <span className="text-[#B4500A]">*</span>
              </Label>
              <Input
                required
                placeholder="e.g. David Ochieng"
                value={newGuard.name}
                onChange={(e) => setNewGuard({ ...newGuard, name: e.target.value })}
                className="h-[46px] rounded-lg border-[#C3CCD8] text-[#0D2842] bg-[#F8FAFC] focus:bg-white"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-[14px] font-medium text-[#0D2842]">
                Email Address (Gmail) <span className="text-[#B4500A]">*</span>
              </Label>
              <Input
                required
                type="email"
                placeholder="david@gmail.com"
                value={newGuard.email}
                onChange={(e) => setNewGuard({ ...newGuard, email: e.target.value })}
                className="h-[46px] rounded-lg border-[#C3CCD8] text-[#0D2842] bg-[#F8FAFC] focus:bg-white"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-[14px] font-medium text-[#0D2842]">
                Phone Number <span className="text-[#B4500A]">*</span>
              </Label>
              <Input
                required
                type="tel"
                placeholder="e.g. +254 712 345 678"
                value={newGuard.phone}
                onChange={(e) => setNewGuard({ ...newGuard, phone: e.target.value })}
                className="h-[46px] rounded-lg border-[#C3CCD8] text-[#0D2842] bg-[#F8FAFC] focus:bg-white"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-[14px] font-medium text-[#0D2842]">
                Initial Password <span className="text-[#B4500A]">*</span>
              </Label>
              <div className="relative">
                <Input
                  required
                  type={showCreatePassword ? "text" : "password"}
                  placeholder="Min 8 chars, A-Z, a-z, 0-9, symbol"
                  minLength={8}
                  value={newGuard.password}
                  onChange={(e) => {
                    setNewGuard({ ...newGuard, password: e.target.value });
                    if (passwordError) setPasswordError(null);
                  }}
                  className="h-[46px] rounded-lg border-[#C3CCD8] text-[#0D2842] bg-[#F8FAFC] focus:bg-white pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowCreatePassword(!showCreatePassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#4A5B70] hover:text-[#0D2842] transition-colors cursor-pointer"
                  aria-label={showCreatePassword ? "Hide password" : "Show password"}
                >
                  {showCreatePassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                </button>
              </div>

              <ul className="mt-2 space-y-1 text-xs">
                {PASSWORD_RULES.map((rule) => {
                  const passed = rule.test(newGuard.password);
                  return (
                    <li
                      key={rule.id}
                      className={`flex items-center gap-1.5 ${
                        passed ? "text-[#166534] font-medium" : "text-[#4A5B70]"
                      }`}
                    >
                      {passed ? (
                        <Check className="w-3.5 h-3.5 text-[#16A34A] shrink-0" />
                      ) : (
                        <Circle className="w-3 h-3 text-[#94A3B8] shrink-0" />
                      )}
                      <span>{rule.label}</span>
                    </li>
                  );
                })}
              </ul>

              {passwordError && (
                <p className="m-0 text-xs font-medium text-[#B4500A]">{passwordError}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label className="text-[14px] font-medium text-[#0D2842]">Assign to Gate</Label>
              <select
                className="flex h-[46px] w-full rounded-lg border border-[#C3CCD8] bg-[#F8FAFC] px-3 py-2 text-sm text-[#0D2842] focus:bg-white focus:outline-none focus:border-[#0A6A90]"
                value={newGuard.gateId}
                onChange={(e) => setNewGuard({ ...newGuard, gateId: e.target.value })}
              >
                <option value="">Unassigned (Can access all)</option>
                {gates.map((gate) => (
                  <option key={gate.id} value={gate.id}>
                    {gate.name}
                  </option>
                ))}
              </select>
              <p className="m-0 text-xs text-[#4A5B70]">
                Select which gate this guard will manage.
              </p>
            </div>

            <div className="pt-3">
              <button
                type="submit"
                disabled={isSubmitting || !passwordCheck.valid}
                className="w-full h-[50px] rounded-lg bg-[#0D2842] hover:bg-[#0A7BA7] text-white text-[15px] font-semibold border-b-4 border-b-[#F68220] flex items-center justify-center transition-colors cursor-pointer disabled:opacity-50"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-5 h-5 mr-2 animate-spin text-[#F68220]" /> Creating Account...
                  </>
                ) : (
                  "Create Guard Account"
                )}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}