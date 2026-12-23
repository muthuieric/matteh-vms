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
} from "lucide-react";
import { signOut } from "@/lib/client-auth";
import { useCompanyProfile } from "@/hooks/useCompanyProfile";
import { DashboardShell, type DashboardNavItem } from "@/components/DashboardShell";
import { actionButtonClass } from "@/components/ui/action-button";
import { Notice } from "@/components/ui/states";
import {
  LockedWorkspace,
  SignedOutRedirect,
  SignOutButton,
  WorkspaceError,
  WorkspaceLoading,
} from "@/components/WorkspaceState";
import { useToast } from "@/components/ui/toast";
import { BRAND_NAME } from "@/lib/brand";
import { SupportPhoneLink } from "@/components/SupportPhoneLink";
import { isAdminPageOpen } from "@/lib/company-access";
import { AdminOtpGate } from "@/components/AdminOtpGate";
import { isSignedOutError, userMessage } from "@/lib/user-message";

const BILLING_PATH = "/dashboard/company-admin/billing";
const SUPPORT_PATH = "/dashboard/company-admin/support";

export default function CompanyAdminLayout({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { toast } = useToast();
  const { user, company, lock, loading, error, refresh } = useCompanyProfile();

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
        label: "Restricted visitors",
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
      await signOut();
      toast({
        type: "success",
        title: "Signed out",
        description: "You have been signed out of your facility workspace.",
      });
      router.push("/login");
    } catch (err: unknown) {
      toast({
        type: "error",
        title: "You are still signed in",
        description: userMessage(err, "Sign-out did not finish. Try again."),
      });
    }
  };

  if (loading) return <WorkspaceLoading label="Opening your dashboard..." />;
  if (!user && (!error || isSignedOutError(error))) return <SignedOutRedirect />;
  if (error) return <WorkspaceError error={error} onRetry={refresh} onSignOut={handleSignOut} />;

  const companyName = company?.name || BRAND_NAME;

  if (!isAdminPageOpen(pathname, lock)) {
    // Billing first: paying is how a soft lock ends.
    const openPages = navItems
      .filter((item) => isAdminPageOpen(item.href, lock))
      .sort((a, b) => Number(b.href === BILLING_PATH) - Number(a.href === BILLING_PATH));
    return (
      <LockedWorkspace
        companyName={companyName}
        actions={
          <>
            {openPages.map((page, index) => (
              <Link
                key={page.href}
                href={page.href}
                className={actionButtonClass(index === 0 ? "primary" : "secondary")}
              >
                <page.icon aria-hidden="true" /> {page.label}
              </Link>
            ))}
            <SupportPhoneLink button />
            <SignOutButton onSignOut={handleSignOut} />
          </>
        }
      >
        {lock === "soft" ? (
          <>
            <p className="m-0">
              Your gates still work: guards can check visitors in and out. This page and the rest of
              your dashboard are closed until the account is unlocked.
            </p>
            <p className="m-0">
              To unlock it, open Billing and pay what is due. The account opens as soon as M-Pesa
              confirms the payment. If nothing is due, contact us.
            </p>
          </>
        ) : (
          <>
            <p className="m-0">Guards cannot check visitors in while the account is locked.</p>
            <p className="m-0">
              Only the {BRAND_NAME} team can remove this lock; a payment alone does not. If you have
              just registered, your account is waiting for approval. Contact us to find out what is
              needed.
            </p>
          </>
        )}
      </LockedWorkspace>
    );
  }

  const lockBanner = lock ? (
    <Notice
      tone="error"
      title={`${companyName} is locked`}
      action={
        lock === "hard" || pathname === BILLING_PATH ? (
          pathname === SUPPORT_PATH ? null : (
            <Link href={SUPPORT_PATH} className={actionButtonClass("secondary", "sm")}>
              Contact support
            </Link>
          )
        ) : (
          <Link href={BILLING_PATH} className={actionButtonClass("secondary", "sm")}>
            Go to billing
          </Link>
        )
      }
    >
      {lock === "soft"
        ? "Your gates still work. You can open Billing, Support, Building Rules and Departments. To unlock the rest, pay what is due in Billing"
        : `Visitor check-ins are paused by the ${BRAND_NAME} team. A payment alone does not remove this lock`}
      . Help: <SupportPhoneLink />
    </Notice>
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
        company={company}
        navItems={navItems.filter((item) => isAdminPageOpen(item.href, lock))}
        banner={lockBanner}
        sidebarFooter={sidebarFooter}
        onSignOut={handleSignOut}
      >
        {children}
      </DashboardShell>
    </AdminOtpGate>
  );
}
