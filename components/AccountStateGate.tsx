"use client";

import { useEffect, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useDashboardProfile } from "@/components/DashboardProfileProvider";
import { SignOutButton, StatePage } from "@/components/WorkspaceState";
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
    <StatePage
      title={disabled ? "This account is disabled" : "Choose a new password"}
      actions={
        disabled ? (
          <SignOutButton
            onSignOut={() =>
              signOut()
                .catch(() => undefined)
                .finally(() => router.push("/login"))
            }
          />
        ) : null
      }
    >
      <p className="m-0" role="status">
        {disabled
          ? "You cannot use it to sign in. Ask your administrator to restore your access."
          : "Taking you to the password page..."}
      </p>
    </StatePage>
  );
}
