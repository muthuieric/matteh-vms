"use client";

import { useCallback, useEffect, useState } from "react";
import { Modal } from "@/components/ui/modal";
import { Stat } from "@/components/ui/stat";
import { LoadError } from "@/components/ui/states";
import { requestJson } from "@/lib/request-json";
import { userMessage } from "@/lib/user-message";
import type { Company } from "../_hooks/useCompanies";

type VisitorStats = { total: number; inside: number; departed: number; pending: number };

export function VisitorStatsModal({
  company,
  onClose,
}: {
  company: Company;
  onClose: () => void;
}) {
  const [stats, setStats] = useState<VisitorStats | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setStats(
        await requestJson<VisitorStats>(
          `/api/superadmin/companies/${company.id}/visitor-stats`,
          "The visitor numbers could not be loaded."
        )
      );
      setError(null);
    } catch (caught) {
      setError(userMessage(caught, "The visitor numbers could not be loaded."));
    } finally {
      setLoading(false);
    }
  }, [company.id]);

  useEffect(() => {
    const timer = setTimeout(() => void load(), 0);
    return () => clearTimeout(timer);
  }, [load]);

  const figures = [
    ["All visitors to date", stats?.total],
    ["Waiting at the gate", stats?.pending],
    ["Inside now", stats?.inside],
    ["Checked out", stats?.departed],
  ] as const;

  return (
    <Modal title={company.name} eyebrow="Visitors" onClose={onClose}>
      {error ? (
        <LoadError
          title="Numbers not loaded"
          message={error}
          onRetry={() => void load()}
          retrying={loading}
        />
      ) : (
        <div className="grid grid-cols-2 gap-3" aria-busy={loading}>
          {figures.map(([label, value]) => (
            <Stat key={label} label={label} value={value?.toLocaleString() ?? null} />
          ))}
        </div>
      )}
    </Modal>
  );
}
