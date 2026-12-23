"use client";

import { useEffect, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useDashboardProfile } from "@/components/DashboardProfileProvider";
import { Button } from "@/components/ui/button";
import { signOut } from "@/lib/client-auth";

/** Mirrors the account checks in lib/api-auth.ts so blocked users see why. */
export function AccountStateGate({ children }: { children: ReactNode }) {
  const router = useRouter();
  const { profile } = useDashboardProfile();
  const disabled = Boolean(profile?.is_archived || profile?.is_compromised);
  const mustChangePassword = !disabled && Boolean(profile?.must_change_password);

  useEffect(() => {
    if (mustChangePassword) router.replace("/reset-password");
  }, [mustChangePassword, router]);

  if (!disabled && !mustChangePassword) return children;

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#F5F7FA] p-6">
      <section className="w-full max-w-md rounded-2xl border border-[#DCE2EA] border-t-4 border-t-[#F68220] bg-white p-7 text-center">
        <h1 className="m-0 mb-2 text-xl font-bold text-[#0D2842]">
          {disabled ? "Account disabled" : "Password change required"}
        </h1>
        <p className="mb-6 text-sm text-[#4A5B70]">
          {disabled
            ? "This account cannot be used. Contact your administrator to restore access."
            : "Taking you to the password page..."}
        </p>
        {disabled && (
          <Button
            type="button"
            onClick={() => void signOut().finally(() => router.push("/login"))}
          >
            Sign out
          </Button>
        )}
      </section>
    </main>
  );
}
