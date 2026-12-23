"use client";

import { useEffect } from "react";
import { supabase } from "@/lib/supabase";

/**
 * Calls onChange once at the start and again whenever a company or one of its
 * payments changes. The signal holds a company id only, so onChange must load
 * the data from the API. Pass a stable function.
 */
export function useCompanyActivity(onChange: () => Promise<void>, enabled = true): void {
  useEffect(() => {
    if (!enabled) return;

    let pending: ReturnType<typeof setTimeout> | undefined;
    const schedule = (delay: number) => {
      clearTimeout(pending);
      pending = setTimeout(() => void onChange(), delay);
    };
    schedule(0);

    const channel = supabase
      .channel("company-activity")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "company_activity" },
        () => schedule(400)
      )
      .subscribe();

    return () => {
      clearTimeout(pending);
      void supabase.removeChannel(channel);
    };
  }, [onChange, enabled]);
}
