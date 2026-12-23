"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { authedFetch } from "@/lib/client-api";
import { supabase } from "@/lib/supabase";
import type { GateVisitor } from "@/lib/visitors/types";

export type VisitorRow = GateVisitor;

export interface VisitorMetrics {
  visitors: VisitorRow[];
  activeInsideCount: number;
  /** Registered today and not let in yet, at every gate. */
  waitingCount: number;
  lifetimeCount: number;
  loading: boolean;
  error: string | null;
  reload: () => Promise<void>;
}

type Loaded = { visitors: VisitorRow[]; total: number; inside: number; waiting: number };
const NONE: Loaded = { visitors: [], total: 0, inside: 0, waiting: 0 };

// Also reloaded on a timer, like the gate list, so a missed or broken Realtime connection
// cannot leave old figures on the screen.
const REFRESH_MS = 30 * 1000;

/**
 * The admin dashboard's visitor log. Realtime only says that a visitor changed;
 * the records come from the API.
 */
export function useVisitorMetrics(companyId: string | null, isLocked: boolean): VisitorMetrics {
  const [data, setData] = useState<Loaded>(NONE);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const latestRef = useRef(0);

  const load = useCallback(async () => {
    const request = ++latestRef.current;
    try {
      const response = await authedFetch("/api/visitors");
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || "Visitors could not be loaded.");
      if (request !== latestRef.current) return;
      setData(result);
      setError(null);
    } catch (err) {
      if (request !== latestRef.current) return;
      setError(err instanceof Error ? err.message : "Visitors could not be loaded.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!companyId || isLocked) return;

    let pending: ReturnType<typeof setTimeout> | undefined;
    const schedule = (delay: number) => {
      clearTimeout(pending);
      pending = setTimeout(() => void load(), delay);
    };
    schedule(0);

    const timer = setInterval(() => {
      if (!document.hidden) void load();
    }, REFRESH_MS);
    const catchUp = () => {
      if (!document.hidden) schedule(0);
    };
    document.addEventListener("visibilitychange", catchUp);
    window.addEventListener("online", catchUp);

    const channel = supabase
      .channel(`company-visitors-${companyId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "visitor_status",
          filter: `company_id=eq.${companyId}`,
        },
        () => schedule(300)
      )
      .subscribe();

    return () => {
      clearTimeout(pending);
      clearInterval(timer);
      document.removeEventListener("visibilitychange", catchUp);
      window.removeEventListener("online", catchUp);
      void supabase.removeChannel(channel);
    };
  }, [companyId, isLocked, load]);

  return {
    visitors: data.visitors,
    activeInsideCount: data.inside,
    waitingCount: data.waiting,
    lifetimeCount: data.total,
    loading: loading && Boolean(companyId) && !isLocked,
    error,
    reload: load,
  };
}
