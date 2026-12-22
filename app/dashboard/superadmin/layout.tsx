"use client";

import { type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { DashboardShell, type DashboardNavItem } from "@/components/DashboardShell";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { useCompanyProfile } from "@/hooks/useCompanyProfile";
import { BRAND_NAME } from "@/lib/brand";
import { AdminOtpGate } from "@/components/AdminOtpGate";
import {
  Lock,
  LayoutDashboard,
  Building2,
  LifeBuoy,
  CreditCard,
  ReceiptText,
  Settings,
} from "lucide-react";

export default function SuperAdminLayout({ children }: { children: ReactNode }) {
  const router = useRouter();
  const { toast } = useToast();
  const { profile, loading } = useCompanyProfile();
  const isVerified = profile?.role === "super_admin" || profile?.role === "superadmin";

  const handleSignOut = async () => {
    try {
      const { error: signOutError } = await supabase.auth.signOut();
      if (signOutError) {
        toast({ type: "error", title: "Sign out failed", description: signOutError.message });
        return;
      }
      toast({
        type: "success",
        title: "Signed out",
        description: "You have been signed out of the platform.",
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

  if (loading && !profile) {
    return (
      <div className="min-h-screen bg-[#0D2842] flex items-center justify-center p-6">
        <div className="rounded-[12px] border border-[#F68220]/40 border-t-4 border-t-[#F68220] bg-[#FFFFFF] px-8 py-6 text-sm font-medium text-[#4A5B70]">
          Verifying platform administrator...
        </div>
      </div>
    );
  }

  if (!isVerified) {
    return (
      <div className="min-h-screen bg-[#F5F7FA] flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-[16px] border border-[#F68220]/40 border-t-4 border-t-[#F68220] bg-[#FFFFFF] p-7 text-center flex flex-col gap-4">
          <Lock className="w-8 h-8 text-[#B4500A] mx-auto" />
          <h1 className="m-0 text-xl font-bold text-[#0D2842]">Unauthorized Access</h1>
          <p className="m-0 text-sm text-[#4A5B70]">
            Super administrator role required to access the platform control panel.
          </p>
          <div className="pt-2 flex flex-col sm:flex-row gap-3">
            <Button
              asChild
              className="flex-1 h-11 rounded-lg bg-[#0D2842] text-white font-bold border-0 border-b-4 border-b-[#F68220] hover:bg-[#0A7BA7] cursor-pointer"
            >
              <Link href="/dashboard/company-admin/support">Contact Support</Link>
            </Button>
            <Button
              type="button"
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

  const navItems: DashboardNavItem[] = [
    { label: "Dashboard", href: "/dashboard/superadmin", icon: LayoutDashboard },
    { label: "Companies", href: "/dashboard/superadmin/companies", icon: Building2 },
    { label: "Support", href: "/dashboard/superadmin/support", icon: LifeBuoy },
    { label: "Billing", href: "/dashboard/superadmin/billing", icon: CreditCard },
    { label: "Transactions", href: "/dashboard/superadmin/transactions", icon: ReceiptText },
    { label: "Settings", href: "/dashboard/superadmin/settings", icon: Settings },
  ];

  return (
    <AdminOtpGate onSignOut={() => void handleSignOut()}>
      <DashboardShell
        title={BRAND_NAME}
        subtitle="Platform Administration"
        navItems={navItems}
        onSignOut={handleSignOut}
      >
        {children}
      </DashboardShell>
    </AdminOtpGate>
  );
}