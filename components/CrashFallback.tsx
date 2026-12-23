"use client";

import Link from "next/link";
import { RefreshCw } from "lucide-react";
import { ActionButton, actionButtonClass } from "@/components/ui/action-button";
import { StatePage } from "@/components/WorkspaceState";

/** Shown instead of a blank screen when a page stops working. */
export function CrashFallback({ onRetry }: { onRetry?: () => void }) {
  return (
    <StatePage
      title="This page stopped working"
      actions={
        <>
          <ActionButton onClick={onRetry ?? (() => window.location.reload())}>
            <RefreshCw aria-hidden="true" /> Try again
          </ActionButton>
          <Link href="/" className={actionButtonClass("secondary")}>
            Go to the home page
          </Link>
        </>
      }
    >
      <p className="m-0" role="alert">
        Something went wrong on our side. What you already saved is safe, but details you were still
        typing may need to be entered again.
      </p>
    </StatePage>
  );
}
