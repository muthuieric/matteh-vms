"use client";

import { useState } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Loader2, Eye, EyeOff, X, Check, Circle } from "lucide-react";
import { PASSWORD_RULES, validatePassword } from "@/lib/password";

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
  const [showChangePassword, setShowChangePassword] = useState(false);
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
              <div className="relative">
                <Input
                  required
                  type={showChangePassword ? "text" : "password"}
                  placeholder="Min 8 chars, A-Z, a-z, 0-9, symbol"
                  minLength={8}
                  value={newPassword}
                  onChange={(e) => {
                    setNewPassword(e.target.value);
                    if (passwordError) setPasswordError(null);
                  }}
                  className="h-[46px] rounded-lg border-[#C3CCD8] text-[#0D2842] bg-[#F8FAFC] focus:bg-white pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowChangePassword(!showChangePassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#4A5B70] hover:text-[#0D2842] transition-colors cursor-pointer"
                  aria-label={showChangePassword ? "Hide password" : "Show password"}
                >
                  {showChangePassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                </button>
              </div>

              <ul className="mt-2 space-y-1 text-xs">
                {PASSWORD_RULES.map((rule) => {
                  const passed = rule.test(newPassword);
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