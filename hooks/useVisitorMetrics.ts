"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";

export interface VisitorRow {
  id: string;
  company_id: string;
  full_name?: string | null;
  name?: string | null;
  purpose?: string | null;
  status?: string | null;
  checked_in_at?: string | null;
  checked_out_at?: string | null;
  custom_fields?: Record<string, unknown> | null;
}

export interface VisitorMetrics {
  visitors: VisitorRow[];
  activeInsideCount: number;
  lifetimeCount: number;
  loading: boolean;
  reload: (companyId: string) => Promise<void>;
}

function hasNonEmptyCustomField(customFields: Record<string, unknown> | null | undefined): boolean {
  if (!customFields || typeof customFields !== "object") return false;
  return Object.values(customFields).some((value) =>
    typeof value === "string"
      ? value.trim() !== ""
      : value != null && String(value).trim() !== ""
  );
}

/**
 * Hook that loads recent visitors + lifetime count for a company and keeps them
 * in sync via a Supabase Realtime channel. Encapsulates the shared visitor-log
 * logic used by admin and guard dashboards.
 */
export function useVisitorMetrics(companyId: string | null): VisitorMetrics {
  const [visitors, setVisitors] = useState<VisitorRow[]>([]);
  const [lifetimeCount, setLifetimeCount] = useState<number>(0);
  const [loading, setLoading] = useState<boolean>(false);

  const isLockedRef = useRef(false);

  const loadVisitorMetrics = useCallback(async (targetCompanyId: string) => {
    setLoading(true);
    try {
      const [visitorRes, lifetimeRes] = await Promise.all([
        supabase
          .from("visitors")
          .select("id, company_id, full_name, name, purpose, status, checked_in_at, checked_out_at, custom_fields")
          .eq("company_id", targetCompanyId)
          .order("checked_in_at", { ascending: false })
          .limit(25),
        supabase
          .from("visitors")
          .select("id", { count: "exact", head: true })
          .eq("company_id", targetCompanyId),
      ]);

      if (visitorRes.error) throw visitorRes.error;
      if (lifetimeRes.error) throw lifetimeRes.error;

      setVisitors((visitorRes.data as VisitorRow[] | null) ?? []);
      setLifetimeCount(lifetimeRes.count ?? 0);
    } catch {
      // Errors are surfaced by the caller via toast.
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!companyId) {
      setVisitors([]);
      setLifetimeCount(0);
      return;
    }

    void loadVisitorMetrics(companyId);

    const channel = supabase
      .channel(`company-visitors-${companyId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "visitors",
          filter: `company_id=eq.${companyId}`,
        },
        () => {
          if (isLockedRef.current) return;
          void loadVisitorMetrics(companyId);
        }
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [companyId, loadVisitorMetrics]);

  const activeInsideCount = visitors.filter(
    (v) => (v.status || "").toLowerCase() === "checked_in" || (!v.checked_out_at && v.checked_in_at)
  ).length;

  return {
    visitors,
    activeInsideCount,
    lifetimeCount,
    loading,
    reload: loadVisitorMetrics,
  };
}

export { hasNonEmptyCustomField };
