"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";

export interface VisitorRow {
  id: string;
  company_id: string;
  name?: string | null;
  phone?: string | null;
  id_number?: string | null;
  host_name?: string | null;
  phone_last4?: string | null;
  id_number_last4?: string | null;
  purpose?: string | null;
  status?: string | null;
  checked_in_at?: string | null;
  checked_out_at?: string | null;
  custom_data?: Record<string, unknown> | null;
}

export interface VisitorMetrics {
  visitors: VisitorRow[];
  activeInsideCount: number;
  lifetimeCount: number;
  loading: boolean;
  error: string | null;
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
  const [error, setError] = useState<string | null>(null);

  const isLockedRef = useRef(false);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const loadVisitorMetrics = useCallback(async (targetCompanyId: string) => {
    if (mountedRef.current) setLoading(true);
    try {
      const [visitorRes, lifetimeRes] = await Promise.all([
        supabase
          .from("visitors")
          .select(
            "id, company_id, name, phone, id_number, host_name, purpose, status, checked_in_at, checked_out_at, custom_data, phone_last4, id_number_last4"
          )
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

      if (mountedRef.current) {
        setVisitors((visitorRes.data as VisitorRow[] | null) ?? []);
        setLifetimeCount(lifetimeRes.count ?? 0);
        setError(null);
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to load visitor metrics.";
      console.error("useVisitorMetrics failed:", err);
      if (mountedRef.current) {
        setError(message);
        setVisitors([]);
        setLifetimeCount(0);
      }
    } finally {
      if (mountedRef.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!companyId) {
      if (mountedRef.current) {
        setVisitors([]);
        setLifetimeCount(0);
        setError(null);
        setLoading(false);
      }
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
    error,
    reload: loadVisitorMetrics,
  };
}

export { hasNonEmptyCustomField };
