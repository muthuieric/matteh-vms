"use client";

import { useState } from "react";
import Link from "next/link";
import { Loader2, ArrowRight, ShieldCheck, ArrowLeft, AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/lib/supabase";
import { useToast } from "@/components/ui/toast";
import { AuthSplitLayout } from "@/components/AuthSplitLayout";
import { BRAND_NAME } from "@/lib/brand";

export default function ForgotPasswordPage() {
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [email, setEmail] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedEmail = email.trim();

    if (!trimmedEmail) {
      const msg = "Please enter your work email address.";
      setErrorMsg(msg);
      toast({ type: "error", title: "Email required", description: msg });
      return;
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(trimmedEmail)) {
      const msg = "Please enter a valid email address.";
      setErrorMsg(msg);
      toast({ type: "error", title: "Invalid email", description: msg });
      return;
    }

    setLoading(true);
    setErrorMsg(null);

    try {
      const { error } = await supabase.auth.resetPasswordForEmail(trimmedEmail, {
        redirectTo: `${window.location.origin}/reset-password`,
      });

      if (error) {
        setErrorMsg(error.message);
        toast({ type: "error", title: "Could not send link", description: error.message });
      } else {
        setEmail(trimmedEmail);
        setSuccess(true);
        toast({
          type: "success",
          title: "Recovery email sent",
          description: `Check ${trimmedEmail} for instructions.`,
        });
      }
    } catch {
      const msg = "A network error occurred. Please try again.";
      setErrorMsg(msg);
      toast({ type: "error", title: "Network error", description: msg });
    } finally {
      setLoading(false);
    }
  };

  const aside = (
    <div className="flex flex-col gap-6 lg:gap-8">
      <div className="w-48 h-16 lg:w-auto lg:h-16 px-4 rounded-lg border border-white/25 bg-white/10 flex items-center justify-center text-sm font-semibold tracking-wider text-white uppercase">
        {BRAND_NAME}
      </div>
      <div className="w-16 h-[4px] bg-[#F68220]" />
      <p className="m-0 text-[12px] leading-relaxed tracking-[0.18em] font-medium text-[#C9D3DF]">
        INTELLIGENT INFRASTRUCTURE, EXPERTLY ENGINEERED.
      </p>
    </div>
  );

  return (
    <AuthSplitLayout aside={aside}>
      <div className="flex flex-col gap-2">
        <p className="m-0 text-[11px] font-semibold tracking-[0.14em] text-[#0A6A90] uppercase">
          ACCOUNT RECOVERY
        </p>
        <h2 className="m-0 text-[24px] sm:text-[28px] leading-tight font-bold tracking-[-0.01em] text-[#0D2842]">
          Reset Password
        </h2>
        <p className="m-0 text-[14px] leading-relaxed text-[#4A5B70]">
          Enter your {BRAND_NAME} email address to receive a recovery link.
        </p>
      </div>

      <div className="bg-[#FFFFFF] border border-[#DCE2EA] border-t-4 border-t-[#0A6A90] rounded-[12px] p-8 sm:p-10 flex flex-col gap-6">
        {success ? (
          <div className="flex flex-col gap-4 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-[#0A7BA7]/30 bg-[#E6F4F9] text-[#0A6A90]">
              <ShieldCheck className="h-6 w-6" />
            </div>
            <p className="m-0 text-[14px] leading-relaxed text-[#4A5B70]">
              We sent a password recovery link to <strong className="text-[#0D2842]">{email}</strong>.
            </p>
            <div className="rounded-lg border border-[#DCE2EA] bg-[#F8FAFC] p-3.5 text-xs leading-relaxed text-[#4A5B70]">
              If you do not see the email within a few minutes, check your spam or junk folder.
            </div>
            <Button
              className="h-[48px] rounded-lg bg-[#0D2842] text-white text-[15px] font-semibold flex items-center justify-center gap-2.5 border-0 border-b-4 border-b-[#F68220] hover:bg-[#0A7BA7] transition-colors cursor-pointer"
              asChild
            >
              <Link href="/login">
                <ArrowLeft className="w-4 h-4 text-[#F68220]" /> Return to Sign In
              </Link>
            </Button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="flex flex-col gap-6" noValidate>
            {errorMsg && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-lg border border-[#F68220]/40 bg-[#FFF4EB] p-3.5 text-sm font-medium text-[#B4500A]"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#F68220]" />
                <span>{errorMsg}</span>
              </div>
            )}

            <div className="flex flex-col gap-2">
              <Label htmlFor="recovery-email" className="text-[14px] font-medium text-[#0D2842]">
                Work email <span className="text-[#B4500A]">*</span>
              </Label>
              <Input
                id="recovery-email"
                name="email"
                required
                type="email"
                autoComplete="email"
                placeholder="admin@building.com"
                className="h-[48px] px-[14px] rounded-lg border-[#C3CCD8] text-[15px] text-[#0D2842] bg-[#F8FAFC] placeholder:text-[#4A5B70]/70 focus:bg-white"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (errorMsg) setErrorMsg(null);
                }}
                disabled={loading}
              />
            </div>

            <Button
              type="submit"
              className="h-[52px] rounded-lg bg-[#0D2842] text-white text-[16px] font-semibold flex items-center justify-center gap-3 border-0 border-b-4 border-b-[#F68220] hover:bg-[#0A7BA7] transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              disabled={loading || !email.trim()}
            >
              {loading ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin text-[#F68220]" /> Sending...
                </>
              ) : (
                <>
                  Send Recovery Link <ArrowRight className="w-5 h-5 stroke-[#F68220]" strokeWidth={2.2} />
                </>
              )}
            </Button>

            <p className="m-0 text-[13px] leading-relaxed text-center text-[#4A5B70]">
              Remembered your password?{" "}
              <Link
                href="/login"
                className="font-semibold text-[#0A6A90] hover:text-[#0A7BA7] underline underline-offset-2"
              >
                Sign in here
              </Link>
            </p>
          </form>
        )}
      </div>
    </AuthSplitLayout>
  );
}