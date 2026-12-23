"use client";

import { useEffect, useState } from "react";
import { ActionButton } from "@/components/ui/action-button";
import { RESEND_COOLDOWN_SECONDS } from "@/lib/visitors/types";

/** Sends a new SMS code, and counts down while the server would refuse one. */
export function ResendCodeButton({
  readyAt,
  sending,
  onResend,
}: {
  /** Time in milliseconds; 0 when no code was sent from this screen. */
  readyAt: number;
  sending: boolean;
  onResend: () => void;
}) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(timer);
  }, []);

  const seconds = Math.min(
    RESEND_COOLDOWN_SECONDS,
    Math.max(0, Math.ceil((readyAt - now) / 1000))
  );
  return (
    <ActionButton
      tone="secondary"
      onClick={onResend}
      busy={sending}
      busyLabel="Sending..."
      disabled={seconds > 0}
      className="tabular-nums"
    >
      {seconds > 0 ? `Resend in ${seconds}s` : "Resend code"}
    </ActionButton>
  );
}
