"use client";

import { useCallback, useRef, useState } from "react";
import { useToast } from "@/components/ui/toast";
import { userMessage } from "@/lib/user-message";

/**
 * Runs one request at a time: a second click does nothing while the first is
 * under way. Resolves to true when it worked; a failure is shown as a toast.
 */
export function useAction() {
  const { toast } = useToast();
  const running = useRef(false);
  /** The name of the running action, or null. */
  const [busy, setBusy] = useState<string | null>(null);

  const run = useCallback(
    async (
      name: string,
      action: () => Promise<unknown>,
      messages: { success: string; failure: string; advice?: string }
    ): Promise<boolean> => {
      if (running.current) return false;
      running.current = true;
      setBusy(name);
      try {
        await action();
        toast({ type: "success", title: messages.success });
        return true;
      } catch (error) {
        toast({
          type: "error",
          title: messages.failure,
          description: userMessage(error, messages.advice ?? "Nothing was changed. Try again."),
        });
        return false;
      } finally {
        running.current = false;
        setBusy(null);
      }
    },
    [toast]
  );

  return { busy, run };
}
