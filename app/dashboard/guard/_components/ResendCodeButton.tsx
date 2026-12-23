"use client";

import { useEffect, useState } from "react";
import { RESEND_COOLDOWN_SECONDS } from "@/lib/visitors/types";

/** Sends a new SMS code, and counts down while the server would refuse one. */
export function ResendCodeButton({
  readyAt,
  sending,
  onResend,
  className,
}: {
  /** Time in milliseconds; 0 when no code was sent from this screen. */
  readyAt: number;
  sending: boolean;
  onResend: () => void;
  className: string;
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
    <button
      type="button"
      onClick={onResend}
      disabled={sending || seconds > 0}
      className={`${className} tabular-nums disabled:opacity-60 disabled:cursor-default`}
    >
      {sending ? "Sending..." : seconds > 0 ? `Resend in ${seconds}s` : "Resend code"}
    </button>
  );
}
