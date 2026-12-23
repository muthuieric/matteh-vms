"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { signOut } from "@/lib/client-auth";
import { supabase } from "@/lib/supabase";
import { isLockBrokenError } from "@/lib/supabase-error-handler";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Loader2, AlertCircle, ArrowRight, ArrowLeft } from "lucide-react";
import { useToast } from "@/components/ui/toast";
import { AuthSplitLayout } from "@/components/AuthSplitLayout";
import { AuthBrandAside } from "@/components/AuthBrandAside";
import { PasswordInput } from "@/components/PasswordInput";

export default function LoginPage() {
  const { toast } = useToast();
  const [email, setEmail] = useState("");
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      const { data: authData, error: authError } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (authError) throw authError;

      if (authData.user) {
        const { data: profile, error: profileError } = await supabase
          .from("profiles")
          .select("role")
          .eq("id", authData.user.id)
          .maybeSingle();

        if (profileError) {
          console.error("Profile lookup failed:", profileError);
          throw new Error("Your profile could not be loaded. Please try again.");
        }

        if (!profile) {
          throw new Error("Profile not found for this account. Please contact your administrator.");
        }

        const rawRole = profile.role || "";
        const userRole = rawRole.trim().toLowerCase();

        if (userRole === "super_admin" || userRole === "superadmin") {
          router.replace("/dashboard/superadmin");
        } else if (userRole === "admin" || userRole === "company_admin") {
          router.replace("/dashboard/company-admin");
        } else if (userRole === "guard") {
          router.replace("/dashboard/guard");
        } else {
          setError(`Your account has an unsupported role: "${rawRole}"`);
          await signOut();
        }
      }
    } catch (err: unknown) {
      if (isLockBrokenError(err)) {
        setLoading(false);
        return;
      }
      const message = err instanceof Error ? err.message : "Invalid login credentials.";
      setError(message);
      toast({
        type: "error",
        title: "Login failed",
        description: message,
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthSplitLayout aside={<AuthBrandAside compact />}>
      <div className="flex items-center justify-between gap-3">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0A6A90] hover:text-[#0A7BA7] transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Home Page
        </Link>
        <span className="text-[11px] font-semibold tracking-[0.14em] text-[#0A6A90] uppercase">
          FACILITY ACCESS
        </span>
      </div>

      <div className="flex flex-col gap-1">
        <h2 className="m-0 text-[24px] sm:text-[26px] leading-tight font-bold tracking-[-0.01em] text-[#0D2842]">
          Sign in
        </h2>
        <p className="m-0 text-[13px] leading-snug text-[#4A5B70]">
          Enter your credentials to access your facility dashboard.
        </p>
      </div>

      <div className="bg-[#FFFFFF] border border-[#DCE2EA] border-t-4 border-t-[#0A6A90] rounded-[12px] p-6 sm:p-7 flex flex-col gap-4">
        <form onSubmit={handleLogin} className="flex flex-col gap-4" noValidate>
          {error && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-lg border border-[#F68220]/40 bg-[#FFF4EB] p-3 text-xs sm:text-sm font-medium text-[#B4500A]"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#F68220]" />
              <span>{error}</span>
            </div>
          )}

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="email" className="text-[13px] font-semibold text-[#0D2842]">
              Email address <span className="text-[#B4500A]">*</span>
            </Label>
            <Input
              id="email"
              name="email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="h-[44px] px-[14px] rounded-lg border-[#C3CCD8] text-[14px] text-[#0D2842] bg-[#F8FAFC] placeholder:text-[#4A5B70]/70 focus:bg-white"
              placeholder="name@company.co.ke"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between">
              <Label htmlFor="password" className="text-[13px] font-semibold text-[#0D2842]">
                Password <span className="text-[#B4500A]">*</span>
              </Label>
              <Link
                href="/forgot-password"
                className="text-xs font-semibold text-[#0A6A90] hover:text-[#0A7BA7] underline underline-offset-4"
              >
                Forgot password?
              </Link>
            </div>
            <PasswordInput
              id="password"
              name="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="h-[44px] px-[14px] rounded-lg border-[#C3CCD8] text-[14px] text-[#0D2842] bg-[#F8FAFC] pr-11 placeholder:text-[#4A5B70]/70 focus:bg-white"
              placeholder="••••••••"
              toggleButtonClassName="right-3 text-[#4A5B70] hover:text-[#0D2842]"
              toggleIconClassName="w-4 h-4"
            />
          </div>

          <Button
            type="submit"
            className="mt-1 h-[46px] rounded-lg bg-[#0D2842] text-white text-[15px] font-semibold flex items-center justify-center gap-2.5 border-0 border-b-4 border-b-[#F68220] hover:bg-[#0A7BA7] transition-colors cursor-pointer"
            disabled={loading}
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin text-[#F68220]" /> Signing in...
              </>
            ) : (
              <>
                Sign in <ArrowRight className="w-4 h-4 stroke-[#F68220]" strokeWidth={2.2} />
              </>
            )}
          </Button>
        </form>

        <p className="m-0 text-[13px] leading-snug text-center text-[#4A5B70]">
          Need a building account?{" "}
          <Link
            href="/register"
            className="font-semibold text-[#0A6A90] hover:text-[#0A7BA7] underline underline-offset-2"
          >
            Register here
          </Link>
        </p>
      </div>
    </AuthSplitLayout>
  );
}