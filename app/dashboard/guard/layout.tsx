"use client";

import { useMemo, useState, type ReactNode } from "react";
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
import { useToast } from "@/components/ui/toast";
import { BRAND_NAME, BRAND_SUPPORT_WHATSAPP } from "@/lib/brand";
import { isSignedOutError, userMessage } from "@/lib/user-message";

export default function GuardLayout({ children }: { children: ReactNode }) {
  const router = useRouter();
  const { toast } = useToast();
  const { user, company, isLocked, loading, error, refresh } = useCompanyProfile();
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

  if (isLocked) {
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
            <a
              href={`https://wa.me/${BRAND_SUPPORT_WHATSAPP}`}
              target="_blank"
              rel="noopener noreferrer"
              className={actionButtonClass("secondary")}
            >
              Contact {BRAND_NAME} on WhatsApp
            </a>
            <SignOutButton onSignOut={handleSignOut} />
          </>
        }
      >
        <p className="m-0">Visitors cannot be checked in or out here right now.</p>
        <p className="m-0">
          Tell your building administrator. They can sign in and open Billing to see what is needed.
          Record visitors on paper until the gate opens again.
        </p>
      </LockedWorkspace>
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
