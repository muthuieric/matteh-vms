"use client";

import { useMemo, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import {
  LayoutDashboard,
  QrCode,
  ShieldCheck,
  Lock,
  AlertTriangle,
} from "lucide-react";
import { useCompanyProfile } from "@/hooks/useCompanyProfile";
import { DashboardShell, type DashboardNavItem } from "@/components/DashboardShell";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { BRAND_NAME } from "@/lib/brand";

export default function GuardLayout({ children }: { children: ReactNode }) {
  const router = useRouter();
  const { toast } = useToast();
  const { company, isLocked, loading, error } = useCompanyProfile();

  const navItems: DashboardNavItem[] = useMemo(
    () => [
      {
        label: "Gate Dashboard",
        href: "/dashboard/guard",
        icon: LayoutDashboard,
      },
      {
        label: "QR & Pass Codes",
        href: "/dashboard/guard/qr",
        icon: QrCode,
      },
    ],
    []
  );

  const handleSignOut = async () => {
    try {
      const { error: signOutError } = await supabase.auth.signOut();
      if (signOutError) {
        toast({
          type: "error",
          title: "Sign out failed",
          description: signOutError.message,
        });
        return;
      }
      toast({
        type: "success",
        title: "Signed out",
        description: "You have been signed out of your gate station.",
      });
      router.push("/login");
    } catch (err: unknown) {
      toast({
        type: "error",
        title: "Sign out error",
        description: err instanceof Error ? err.message : "Could not sign out.",
      });
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F5F7FA] flex items-center justify-center p-6">
        <div className="rounded-[12px] border border-[#DCE2EA] border-t-4 border-t-[#0A6A90] bg-[#FFFFFF] px-8 py-6 text-sm font-medium text-[#4A5B70]">
          Initializing gate station...
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-[#F5F7FA] flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-[16px] border border-[#F68220]/40 border-t-4 border-t-[#F68220] bg-[#FFFFFF] p-7 text-center flex flex-col gap-4">
          <AlertTriangle className="w-8 h-8 text-[#B4500A] mx-auto" />
          <h1 className="m-0 text-xl font-bold text-[#0D2842]">Gate Station Error</h1>
          <p className="m-0 text-sm text-[#4A5B70]">{error}</p>
          <Button
            type="button"
            onClick={() => void handleSignOut()}
            className="h-11 w-full rounded-lg bg-[#0D2842] text-white font-semibold border-0 border-b-4 border-b-[#F68220] hover:bg-[#0A7BA7] cursor-pointer"
          >
            Return to Sign In
          </Button>
        </div>
      </div>
    );
  }

  if (isLocked) {
    return (
      <div className="min-h-screen bg-[#0D2842] flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-[16px] border border-white/15 border-t-4 border-t-[#F68220] bg-[#102A47] p-8 text-center text-white flex flex-col gap-4">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-[#F68220]/40 bg-[#FFF4EB]/10 text-[#F68220]">
            <Lock className="w-7 h-7" />
          </div>
          <p className="m-0 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#F68220]">
            GATE STATION LOCKED
          </p>
          <h1 className="m-0 text-2xl font-bold tracking-tight text-white">
            {company?.name || BRAND_NAME} Access Paused
          </h1>
          <p className="m-0 text-sm text-[#C9D3DF] leading-relaxed">
            Gate operations are currently locked. Contact your facility administrator to restore access.
          </p>
          <div className="pt-2 flex flex-col sm:flex-row gap-3">
            <Button
              asChild
              className="flex-1 h-11 rounded-lg bg-[#F68220] text-[#0D2842] font-bold hover:bg-[#ff9338]"
            >
              <Link href="/dashboard/company-admin/support">Contact Support</Link>
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => void handleSignOut()}
              className="flex-1 h-11 rounded-lg border-white/25 bg-white/5 text-white hover:bg-white/10 cursor-pointer"
            >
              Sign out
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <DashboardShell
      title={company?.name || BRAND_NAME}
      subtitle="Gate Security"
      navItems={navItems}
      onSignOut={handleSignOut}
    >
      {children}
    </DashboardShell>
  );
}
