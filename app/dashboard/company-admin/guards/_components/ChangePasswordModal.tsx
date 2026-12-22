"use client";

import { useState } from "react";
import { Label } from "@/components/ui/label";
import { Loader2, X } from "lucide-react";
import { PasswordInput } from "@/components/PasswordInput";
import { PasswordRuleChecklist } from "@/components/PasswordRuleChecklist";
import { MIN_PASSWORD_LENGTH, validatePassword } from "@/lib/policy";

interface ChangePasswordModalProps {
  isOpen: boolean;
  guardId: string;
  guardName: string;
  onClose: () => void;
  onSubmit: (guardId: string, guardName: string, password: string) => void;
  isChangingPassword: boolean;
}

export function ChangePasswordModal({
  isOpen,
  guardId,
  guardName,
  onClose,
  onSubmit,
  isChangingPassword,
}: ChangePasswordModalProps) {
  const [newPassword, setNewPassword] = useState("");
  const [passwordError, setPasswordError] = useState<string | null>(null);

  if (!isOpen) return null;

  const passwordCheck = validatePassword(newPassword);

  return (
    <div
      className="fixed inset-0 bg-[#0D2842]/75 z-50 flex items-center justify-center p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md shadow-2xl relative border border-[#DCE2EA] rounded-[12px] overflow-hidden bg-[#FFFFFF]"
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
          <p className="m-0 text-[11px] font-semibold tracking-[0.14em] text-[#B4500A] uppercase">
            ACCOUNT SECURITY
          </p>
          <h2 className="m-0 mt-1 text-xl font-bold text-[#0D2842]">Change Guard Password</h2>
          <p className="m-0 mt-1 text-sm text-[#4A5B70]">
            Set a new sign-in password for <strong className="text-[#0D2842]">{guardName}</strong>.
          </p>
        </div>

        <div className="p-7">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const check = validatePassword(newPassword);
              if (!check.valid) {
                setPasswordError(check.error);
                return;
              }
              setPasswordError(null);
              onSubmit(guardId, guardName, newPassword);
            }}
            className="space-y-4"
          >
            <div className="space-y-1.5">
              <Label className="text-[14px] font-medium text-[#0D2842]">
                New Password <span className="text-[#B4500A]">*</span>
              </Label>
              <PasswordInput
                required
                placeholder="Min 8 chars, A-Z, a-z, 0-9, symbol"
                minLength={MIN_PASSWORD_LENGTH}
                value={newPassword}
                onChange={(e) => {
                  setNewPassword(e.target.value);
                  if (passwordError) setPasswordError(null);
                }}
                className="h-[46px] rounded-lg border-[#C3CCD8] text-[#0D2842] bg-[#F8FAFC] focus:bg-white"
                toggleButtonClassName="right-3 text-[#4A5B70] hover:text-[#0D2842]"
                toggleIconClassName="w-5 h-5"
              />

              <PasswordRuleChecklist password={newPassword} />

              {passwordError && (
                <p className="m-0 text-xs font-medium text-[#B4500A]">{passwordError}</p>
              )}
            </div>

            <div className="pt-3">
              <button
                type="submit"
                disabled={isChangingPassword || !passwordCheck.valid}
                className="w-full h-[50px] rounded-lg bg-[#0D2842] hover:bg-[#0A7BA7] text-white text-[15px] font-semibold border-b-4 border-b-[#F68220] flex items-center justify-center transition-colors cursor-pointer disabled:opacity-50"
              >
                {isChangingPassword ? (
                  <>
                    <Loader2 className="w-5 h-5 mr-2 animate-spin text-[#F68220]" /> Updating...
                  </>
                ) : (
                  "Update Password"
                )}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}