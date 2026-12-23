"use client";

import { type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { signOut } from "@/lib/client-auth";
import { DashboardShell, type DashboardNavItem } from "@/components/DashboardShell";
import { actionButtonClass } from "@/components/ui/action-button";
import {
  SignedOutRedirect,
  SignOutButton,
  StatePage,
  WorkspaceError,
  WorkspaceLoading,
} from "@/components/WorkspaceState";
import { useToast } from "@/components/ui/toast";
import { useCompanyProfile } from "@/hooks/useCompanyProfile";
import { BRAND_NAME, BRAND_SUPPORT_WHATSAPP } from "@/lib/brand";
import { AdminOtpGate } from "@/components/AdminOtpGate";
import { isSignedOutError, userMessage } from "@/lib/user-message";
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
  const { user, profile, loading, error, refresh } = useCompanyProfile();
  const isVerified = profile?.role === "super_admin" || profile?.role === "superadmin";

  const handleSignOut = async () => {
    try {
      await signOut();
      toast({
        type: "success",
        title: "Signed out",
        description: "You have been signed out of the platform.",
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

  if (loading && !profile) return <WorkspaceLoading label="Opening the platform dashboard..." />;
  if (!user && (!error || isSignedOutError(error))) return <SignedOutRedirect />;
  if (error && !profile) {
    return <WorkspaceError error={error} onRetry={refresh} onSignOut={handleSignOut} />;
  }

  if (!isVerified) {
    return (
      <StatePage
        icon={<Lock aria-hidden="true" />}
        title="This area is for platform administrators"
        actions={
          <>
            <Link href="/" className={actionButtonClass("primary")}>
              Go to the home page
            </Link>
            <a
              href={`https://wa.me/${BRAND_SUPPORT_WHATSAPP}`}
              target="_blank"
              rel="noopener noreferrer"
              className={actionButtonClass("secondary")}
            >
              Contact support
            </a>
            <SignOutButton onSignOut={handleSignOut} />
          </>
        }
      >
        <p className="m-0">
          You are signed in with an account that cannot open it. Sign out, then sign in with a
          platform administrator account.
        </p>
      </StatePage>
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
