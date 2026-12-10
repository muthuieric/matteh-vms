"use client";

import { useEffect, useState, type ReactNode } from "react";
import { supabase } from "@/lib/supabase";
import { DashboardShell, type DashboardNavItem } from "@/components/DashboardShell";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { BRAND_NAME } from "@/lib/brand";
import { Lock } from "lucide-react";

export default function SuperAdminLayout({ children }: { children: ReactNode }) {
  const [isVerified, setIsVerified] = useState(false);
  const [loading, setLoading] = useState(true);
  const { toast } = useToast();

  useEffect(() => {
    const verifyRole = async () => {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (!session?.user) {
          setLoading(false);
          return;
        }

        const { data: profile } = await supabase
          .from("profiles")
          .select("role")
          .eq("id", session.user.id)
          .maybeSingle();

        const isSuperAdmin =
          profile?.role === "super_admin" || profile?.role === "superadmin";
        setIsVerified(isSuperAdmin);
      } catch (err) {
        console.error("Role verification failed:", err);
        setIsVerified(false);
      } finally {
        setLoading(false);
      }
    };

    void verifyRole();
  }, []);

  const handleSignOut = async () => {
    try {
      const { error: signOutError } = await supabase.auth.signOut();
      if (signOutError) {
        toast({ type: "error", title: "Sign out failed", description: signOutError.message });
        return;
      }
      toast({ type: "success", title: "Signed out", description: "You have been signed out of the platform." });
      window.location.assign("/login");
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
              <a href="/dashboard/company-admin/support">Contact Support</a>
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
    { label: "Dashboard", href: "/dashboard/superadmin", icon: Lock },
    { label: "Companies", href: "/dashboard/superadmin/companies", icon: Lock },
    { label: "Support", href: "/dashboard/superadmin/support", icon: Lock },
    { label: "Billing", href: "/dashboard/superadmin/billing", icon: Lock },
    { label: "Transactions", href: "/dashboard/superadmin/transactions", icon: Lock },
  ];

  return (
    <DashboardShell
      title={BRAND_NAME}
      subtitle="Platform Administration"
      navItems={navItems}
      onSignOut={handleSignOut}
    >
      {children}
    </DashboardShell>
  );
}
