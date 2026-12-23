"use client";

import { useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { signOut } from "@/lib/client-auth";
import { LayoutDashboard, RefreshCw } from "lucide-react";
import { useCompanyProfile } from "@/hooks/useCompanyProfile";
import { DashboardShell, type DashboardNavItem } from "@/components/DashboardShell";
import { ActionButton, actionButtonClass } from "@/components/ui/action-button";
import {
  LockedWorkspace,
  SignedOutRedirect,
  SignOutButton,
  WorkspaceError,
  WorkspaceLoading,
} from "@/components/WorkspaceState";
import { SupportPhoneLink } from "@/components/SupportPhoneLink";
import { useToast } from "@/components/ui/toast";
import { BRAND_NAME } from "@/lib/brand";
import { isSignedOutError, userMessage } from "@/lib/user-message";

export default function GuardLayout({ children }: { children: ReactNode }) {
  const router = useRouter();
  const { toast } = useToast();
  const { user, profile, company, lock, loading, error, refresh } = useCompanyProfile();
  const [checking, setChecking] = useState(false);

  const navItems: DashboardNavItem[] = useMemo(
    () => [
      {
        label: "Gate Dashboard",
        href: "/dashboard/guard",
        icon: LayoutDashboard,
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
        description: "You have been signed out of your gate station.",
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

  if (loading) return <WorkspaceLoading label="Opening the gate dashboard..." />;
  if (!user && (!error || isSignedOutError(error))) return <SignedOutRedirect />;
  if (error) return <WorkspaceError error={error} onRetry={refresh} onSignOut={handleSignOut} />;

  // In a soft lock the gate works as usual. Its API still refuses administrators, who have
  // their own pages.
  if (lock === "soft" && profile?.role !== "guard") {
    return (
      <LockedWorkspace
        companyName={company?.name || BRAND_NAME}
        actions={
          <>
            <Link href="/dashboard/company-admin/billing" className={actionButtonClass("primary")}>
              See what is due and pay
            </Link>
            <SupportPhoneLink button />
            <SignOutButton onSignOut={handleSignOut} />
          </>
        }
      >
        <p className="m-0">Only guards can use the gate dashboard while the account is locked.</p>
      </LockedWorkspace>
    );
  }

  if (lock === "hard") {
    return (
      <LockedWorkspace
        companyName={company?.name || BRAND_NAME}
        actions={
          <>
            <ActionButton
              busy={checking}
              busyLabel="Checking..."
              onClick={() => {
                setChecking(true);
                void refresh().finally(() => setChecking(false));
              }}
            >
              <RefreshCw aria-hidden="true" /> Check again
            </ActionButton>
            <SupportPhoneLink button />
            <SignOutButton onSignOut={handleSignOut} />
          </>
        }
      >
        <p className="m-0">Visitors cannot be checked in or out here right now.</p>
        <p className="m-0">
          Tell your building administrator. They can sign in to see what is needed, or call us.
        </p>
      </LockedWorkspace>
    );
  }

  return (
    <DashboardShell
      title={company?.name || BRAND_NAME}
      subtitle="Gate Security"
      company={company}
      navItems={navItems}
      onSignOut={handleSignOut}
    >
      {children}
    </DashboardShell>
  );
}
