"use client";

import { useEffect } from "react";
import { installLockBrokenRejectionHandler } from "@/lib/supabase-error-handler";

export function LockBrokenRejectionSuppressor() {
  useEffect(() => {
    const unsub = installLockBrokenRejectionHandler();
    return unsub;
  }, []);
  return null;
}
