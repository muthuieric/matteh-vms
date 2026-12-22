"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Lock, ArrowRight, ShieldCheck, AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PasswordInput } from "@/components/PasswordInput";
import { Label } from "@/components/ui/label";
import { supabase } from "@/lib/supabase";
import {
  isStrongPassword,
  MIN_PASSWORD_LENGTH,
  PASSWORD_REQUIREMENTS_MESSAGE,
} from "@/lib/policy";
import { useToast } from "@/components/ui/toast";
import { PublicHeader } from "@/components/PublicHeader";

export default function ResetPasswordPage() {
  const router = useRouter();
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!isStrongPassword(password)) {
      setErrorMsg(PASSWORD_REQUIREMENTS_MESSAGE);
      return;
    }

    if (password !== confirmPassword) {
      setErrorMsg("Passwords do not match.");
      return;
    }

    setLoading(true);
    try {
      const { error } = await supabase.auth.updateUser({ password });

      if (error) {
        setErrorMsg(error.message);
        toast({ type: "error", title: "Update failed", description: error.message });
      } else {
        toast({
          type: "success",
          title: "Password updated",
          description: "Your password has been updated. Please sign in.",
        });
        router.push("/login");
      }
    } catch {
      const msg = "A network error occurred. Please try again.";
      setErrorMsg(msg);
      toast({ type: "error", title: "Network error", description: msg });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#F5F7FA] text-[#26384D]">
      <PublicHeader />
      <main className="flex flex-1 items-center justify-center p-4 sm:p-6">
        <div className="w-full max-w-md rounded-[12px] border border-[#DCE2EA] border-t-4 border-t-[#0A6A90] bg-[#FFFFFF] p-6 sm:p-8">
          <div className="space-y-1.5 text-center pb-6 border-b border-[#DCE2EA]">
            <div className="mx-auto mb-2.5 flex h-11 w-11 items-center justify-center rounded-xl bg-[#0D2842] text-[#F68220]">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <p className="m-0 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#0A6A90]">
              SECURITY CREDENTIALS
            </p>
            <h1 className="m-0 text-2xl font-bold tracking-tight text-[#0D2842]">
              Set New Password
            </h1>
            <p className="m-0 text-sm text-[#4A5B70]">
              Choose a strong password for your account.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4 pt-6">
            {errorMsg && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-lg border border-[#F68220]/40 bg-[#FFF4EB] p-3.5 text-sm font-medium text-[#B4500A]"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#F68220]" />
                <span>{errorMsg}</span>
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="new-password" className="font-semibold text-[#0D2842]">
                New Password <span className="text-[#B4500A]">*</span>
              </Label>
              <p id="reset-password-rules" className="m-0 text-xs text-[#4A5B70] leading-relaxed">
                {PASSWORD_REQUIREMENTS_MESSAGE}
              </p>
              <PasswordInput
                id="new-password"
                name="password"
                required
                minLength={MIN_PASSWORD_LENGTH}
                autoComplete="new-password"
                aria-describedby="reset-password-rules"
                placeholder="Enter new password"
                className="h-11 rounded-lg border-[#C3CCD8] bg-[#F8FAFC] text-base text-[#0D2842] placeholder:text-[#4A5B70]/70 focus:bg-white md:text-sm"
                leadingIcon={<Lock className="h-4 w-4" />}
                toggleButtonClassName="right-2.5 text-[#4A5B70] hover:text-[#0D2842]"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (errorMsg) setErrorMsg(null);
                }}
                disabled={loading}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="confirm-password" className="font-semibold text-[#0D2842]">
                Confirm New Password <span className="text-[#B4500A]">*</span>
              </Label>
              <PasswordInput
                id="confirm-password"
                name="confirmPassword"
                required
                minLength={MIN_PASSWORD_LENGTH}
                autoComplete="new-password"
                placeholder="Retype new password"
                className="h-11 rounded-lg border-[#C3CCD8] bg-[#F8FAFC] text-base text-[#0D2842] placeholder:text-[#4A5B70]/70 focus:bg-white md:text-sm"
                leadingIcon={<Lock className="h-4 w-4" />}
                toggleButtonClassName="right-2.5 text-[#4A5B70] hover:text-[#0D2842]"
                value={confirmPassword}
                onChange={(e) => {
                  setConfirmPassword(e.target.value);
                  if (errorMsg) setErrorMsg(null);
                }}
                disabled={loading}
              />
            </div>

            <Button
              type="submit"
              className="h-11 w-full rounded-lg bg-[#0D2842] text-sm font-semibold text-white border-0 border-b-4 border-b-[#F68220] hover:bg-[#0A7BA7] transition-colors cursor-pointer"
              disabled={loading}
            >
              {loading ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin text-[#F68220]" /> Updating...
                </>
              ) : (
                <>
                  Update Password <ArrowRight className="ml-2 h-4 w-4 text-[#F68220]" />
                </>
              )}
            </Button>
          </form>
        </div>
      </main>
    </div>
  );
}