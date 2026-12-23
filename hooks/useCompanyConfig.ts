"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { userMessage } from "@/lib/user-message";
import { VisitorClient } from "@/lib/visitor-client";
import type { PublicCompanyConfig } from "@/lib/visitors/types";

/** The building's name and form rules for a public page, with a way to load them again. */
export function useCompanyConfig(companyId: string) {
  const client = useMemo(() => new VisitorClient(companyId), [companyId]);
  const [config, setConfig] = useState<PublicCompanyConfig | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setConfig(await client.loadConfig());
      setError(null);
    } catch (reason) {
      setError(userMessage(reason, "This building's page could not be loaded."));
    } finally {
      setLoading(false);
    }
  }, [client]);

  useEffect(() => {
    const timer = setTimeout(() => void load(), 0);
    return () => clearTimeout(timer);
  }, [load]);

  return { client, config, error, loading, reload: load };
}
