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
import { AdminOtpGate } from "@/components/AdminOtpGate";
import { isSignedOutError, userMessage } from "@/lib/user-message";

const BILLING_PATH = "/dashboard/company-admin/billing";
const SUPPORT_PATH = "/dashboard/company-admin/support";

// A locked company must still be able to pay and to ask for help.
const LOCKED_PATHS = [
  BILLING_PATH,
  "/dashboard/company-admin/payment-success",
  SUPPORT_PATH,
];

function isAllowedWhileLocked(path: string): boolean {
  return LOCKED_PATHS.some((allowed) => path === allowed || path.startsWith(`${allowed}/`));
}

export default function CompanyAdminLayout({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { toast } = useToast();
  const { user, company, isLocked, loading, error, refresh } = useCompanyProfile();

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
  const heldByMatteh = Boolean(company?.hard_locked);

  if (isLocked && !isAllowedWhileLocked(pathname)) {
    return (
      <LockedWorkspace
        companyName={companyName}
        actions={
          <>
            <Link
              href={heldByMatteh ? SUPPORT_PATH : BILLING_PATH}
              className={actionButtonClass("primary")}
            >
              {heldByMatteh ? (
                "Contact support"
              ) : (
                <>
                  <CreditCard aria-hidden="true" /> See what is due and pay
                </>
              )}
            </Link>
            <Link
              href={heldByMatteh ? BILLING_PATH : SUPPORT_PATH}
              className={actionButtonClass("secondary")}
            >
              {heldByMatteh ? "Open billing" : "Contact support"}
            </Link>
            <SignOutButton onSignOut={handleSignOut} />
          </>
        }
      >
        <p className="m-0">Guards cannot check visitors in while the account is locked.</p>
        {heldByMatteh ? (
          <p className="m-0">
            The {BRAND_NAME} team placed this hold, so a payment alone does not remove it. Contact
            support to find out what is needed.
          </p>
        ) : (
          <p className="m-0">
            This usually means a payment is due. The account opens again as soon as M-Pesa confirms
            it. If you have just registered, your account may still be waiting for approval.
          </p>
        )}
      </LockedWorkspace>
    );
  }

  const lockBanner = isLocked ? (
    <Notice
      tone="error"
      title={`${companyName} is locked`}
      action={
        pathname === BILLING_PATH && !heldByMatteh ? null : (
          <Link
            href={heldByMatteh ? SUPPORT_PATH : BILLING_PATH}
            className={actionButtonClass("secondary", "sm")}
          >
            {heldByMatteh ? "Contact support" : "Go to billing"}
          </Link>
        )
      }
    >
      {heldByMatteh
        ? `Visitor check-ins are paused by the ${BRAND_NAME} team. A payment alone does not remove this hold.`
        : "Visitor check-ins are paused. If a payment is due, the account opens again as soon as M-Pesa confirms it."}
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
