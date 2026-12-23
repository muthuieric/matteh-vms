"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ActionButton } from "@/components/ui/action-button";
import { Notice } from "@/components/ui/states";
import { userMessage } from "@/lib/user-message";

/** Still a plain form, so it works before the page's scripts have loaded. */
export function ExitForm({ token }: { token: string }) {
  const router = useRouter();
  const sending = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const confirm = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (sending.current) return;
    sending.current = true;
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/exit/confirm", {
        method: "POST",
        body: new FormData(event.currentTarget),
      });
      if (!response.ok) {
        const result = await response.json().catch(() => null);
        throw new Error(result?.error || "You were not checked out. Speak to the guard.");
      }
      // The page then shows the pass as used.
      router.refresh();
    } catch (reason) {
      setError(userMessage(reason, "You were not checked out. Speak to the guard."));
      sending.current = false;
      setBusy(false);
    }
  };

  return (
    <form action="/api/exit/confirm" method="POST" onSubmit={confirm} className="space-y-4">
      <input type="hidden" name="token" value={token} />
      {error && <Notice tone="error">{error}</Notice>}
      <ActionButton
        type="submit"
        size="lg"
        className="w-full"
        busy={busy}
        busyLabel="Checking out..."
      >
        I am leaving now
      </ActionButton>
    </form>
  );
}
