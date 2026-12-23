"use client";

import { useMemo, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  QrCode,
  ShieldCheck,
  Shield,
  Building2,
  CreditCard,
  AlertTriangle,
  Settings,
  LifeBuoy,
  Lock,
} from "lucide-react";
import { supabase } from "@/lib/supabase";
import { useCompanyProfile } from "@/hooks/useCompanyProfile";
import { DashboardShell, type DashboardNavItem } from "@/components/DashboardShell";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { BRAND_NAME } from "@/lib/brand";
import { AdminOtpGate } from "@/components/AdminOtpGate";

// A locked company must still be able to pay and to ask for help.
const LOCKED_PATHS = [
  "/dashboard/company-admin/billing",
  "/dashboard/company-admin/payment-success",
  "/dashboard/company-admin/support",
];

function isAllowedWhileLocked(path: string): boolean {
  return LOCKED_PATHS.some((allowed) => path === allowed || path.startsWith(`${allowed}/`));
}

export default function CompanyAdminLayout({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { toast } = useToast();
  const { company, isLocked, loading, error } = useCompanyProfile();

  const navItems: DashboardNavItem[] = useMemo(
    () => [
      {
        label: "Overview",
        href: "/dashboard/company-admin",
        icon: LayoutDashboard,
      },
      {
        label: "QR & Pass Codes",
        href: "/dashboard/company-admin/qr",
        icon: QrCode,
      },
      {
        label: "Guards & Gates",
        href: "/dashboard/company-admin/guards",
        icon: Shield,
      },
      {
        label: "Building Rules",
        href: "/dashboard/company-admin/rules",
        icon: ShieldCheck,
      },
      {
        label: "Departments",
        href: "/dashboard/company-admin/departments",
        icon: Building2,
      },
      {
        label: "Blacklist",
        href: "/dashboard/company-admin/blacklist",
        icon: AlertTriangle,
      },
      {
        label: "Billing",
        href: "/dashboard/company-admin/billing",
        icon: CreditCard,
      },
      {
        label: "Settings",
        href: "/dashboard/company-admin/settings",
        icon: Settings,
      },
      {
        label: "Support",
        href: "/dashboard/company-admin/support",
        icon: LifeBuoy,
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
        description: "You have been signed out of your facility workspace.",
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
          Loading facility workspace...
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-[#F5F7FA] flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-[16px] border border-[#F68220]/40 border-t-4 border-t-[#F68220] bg-[#FFFFFF] p-7 text-center flex flex-col gap-4">
          <AlertTriangle className="w-8 h-8 text-[#B4500A] mx-auto" />
          <h1 className="m-0 text-xl font-bold text-[#0D2842]">Workspace Error</h1>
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

  if (isLocked && !isAllowedWhileLocked(pathname)) {
    return (
      <div className="min-h-screen bg-[#0D2842] flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-[16px] border border-white/15 border-t-4 border-t-[#F68220] bg-[#102A47] p-8 text-center text-white flex flex-col gap-4">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-[#F68220]/40 bg-[#FFF4EB]/10 text-[#F68220]">
            <Lock className="w-7 h-7" />
          </div>
          <p className="m-0 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#F68220]">
            ACCOUNT LOCKED
          </p>
          <h1 className="m-0 text-2xl font-bold tracking-tight text-white">
            {company?.name || BRAND_NAME} Access Paused
          </h1>
          <p className="m-0 text-sm text-[#C9D3DF] leading-relaxed">
            Visitor check-ins and administrative controls are currently locked. Contact Matteh
            support or review billing to restore access.
          </p>
          <div className="pt-2 flex flex-col sm:flex-row gap-3">
            <Button
              asChild
              className="flex-1 h-11 rounded-lg bg-[#F68220] text-[#0D2842] font-bold hover:bg-[#ff9338]"
            >
              <Link href="/dashboard/company-admin/billing">Go to Billing</Link>
            </Button>
            <Button
              asChild
              className="flex-1 h-11 rounded-lg bg-white/10 text-white font-bold hover:bg-white/20"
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

  const lockBanner = isLocked ? (
    <div
      role="status"
      className="rounded-xl border border-[#F68220]/40 bg-[#FFF4EB] px-4 py-3 text-sm font-medium text-[#B4500A] flex flex-wrap items-center justify-between gap-3"
    >
      <span>
        <strong>{company?.name || BRAND_NAME}</strong> is locked. Only Billing and Support are
        available until access is restored.
      </span>
      <Link
        href="/dashboard/company-admin/support"
        className="text-xs font-semibold text-[#0A6A90] underline underline-offset-2 hover:text-[#0D2842]"
      >
        Contact support
      </Link>
    </div>
  ) : null;

  const sidebarFooter = company ? (
    <div className="rounded-lg bg-[#102A47] border border-white/10 p-3">
      <p className="m-0 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#F68220]">
        Active Building
      </p>
      <p className="m-0 mt-1 text-xs font-semibold text-white truncate">{company.name}</p>
    </div>
  ) : null;

  return (
    <AdminOtpGate onSignOut={() => void handleSignOut()}>
      <DashboardShell
        title={company?.name || BRAND_NAME}
        subtitle="Company Admin"
        navItems={isLocked ? navItems.filter((item) => isAllowedWhileLocked(item.href)) : navItems}
        banner={lockBanner}
        sidebarFooter={sidebarFooter}
        onSignOut={handleSignOut}
      >
        {children}
      </DashboardShell>
    </AdminOtpGate>
  );
}