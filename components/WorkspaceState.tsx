"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertTriangle, Loader2, Lock, LogOut, RefreshCw } from "lucide-react";
import { ActionButton, actionButtonClass } from "@/components/ui/action-button";
import { userMessage } from "@/lib/user-message";

/** Full-page card for the moments when a dashboard cannot be shown. */
export function StatePage({
  icon,
  title,
  children,
  actions,
}: {
  icon?: ReactNode;
  title: string;
  children?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-[#F5F7FA] p-4 sm:p-6">
      <section className="flex w-full max-w-md flex-col gap-4 rounded-[16px] border border-[#DCE2EA] border-t-4 border-t-[#F68220] bg-white p-6 text-center sm:p-8">
        {icon && (
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#FFF4EB] text-[#B4500A] [&_svg]:h-7 [&_svg]:w-7">
            {icon}
          </span>
        )}
        <h1 className="m-0 text-xl font-bold text-[#0D2842] sm:text-2xl">{title}</h1>
        {children && (
          <div className="space-y-3 text-sm leading-relaxed text-[#4A5B70]">{children}</div>
        )}
        {actions && <div className="flex flex-col gap-3 pt-2">{actions}</div>}
      </section>
    </main>
  );
}

export function WorkspaceLoading({ label }: { label: string }) {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-[#F5F7FA] p-6">
      <div role="status" className="flex flex-col items-center gap-3 text-sm font-medium text-[#4A5B70]">
        <Loader2 className="h-9 w-9 animate-spin text-[#0A6A90]" aria-hidden="true" />
        {label}
      </div>
    </main>
  );
}

/** Signed-out visitors belong on the sign-in page, not on an error screen. */
export function SignedOutRedirect() {
  const router = useRouter();
  useEffect(() => {
    router.replace("/login");
  }, [router]);

  return (
    <StatePage
      title="You are signed out"
      actions={
        <Link href="/login" className={actionButtonClass("primary")}>
          Go to sign in
        </Link>
      }
    >
      <p className="m-0" role="status">
        Taking you to the sign-in page...
      </p>
    </StatePage>
  );
}

export function SignOutButton({ onSignOut }: { onSignOut: () => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  return (
    <ActionButton
      tone="secondary"
      busy={busy}
      busyLabel="Signing out..."
      onClick={() => {
        setBusy(true);
        void onSignOut().finally(() => setBusy(false));
      }}
    >
      <LogOut aria-hidden="true" /> Sign out
    </ActionButton>
  );
}

export function WorkspaceError({
  error,
  onRetry,
  onSignOut,
}: {
  error: string;
  onRetry: () => Promise<void>;
  onSignOut: () => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  return (
    <StatePage
      icon={<AlertTriangle aria-hidden="true" />}
      title="Your dashboard could not be opened"
      actions={
        <>
          <ActionButton
            busy={busy}
            busyLabel="Trying again..."
            onClick={() => {
              setBusy(true);
              void onRetry().finally(() => setBusy(false));
            }}
          >
            <RefreshCw aria-hidden="true" /> Try again
          </ActionButton>
          <SignOutButton onSignOut={onSignOut} />
        </>
      }
    >
      <p className="m-0" role="alert">
        {userMessage(error, "Your account details could not be loaded. Try again in a moment.")}
      </p>
    </StatePage>
  );
}

/** The heading, reason and next step of a locked company, for its administrator or a guard. */
export function LockedWorkspace({
  companyName,
  children,
  actions,
}: {
  companyName: string;
  children: ReactNode;
  actions: ReactNode;
}) {
  return (
    <StatePage icon={<Lock aria-hidden="true" />} title={`${companyName} is locked`} actions={actions}>
      {children}
    </StatePage>
  );
}
