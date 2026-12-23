"use client";

import { useCallback, useEffect, useState } from "react";
import { Banknote, Building2, ShieldCheck, TrendingUp, Users } from "lucide-react";
import { CompanyLogo } from "@/components/CompanyLogo";
import { PageHeader } from "@/components/PageHeader";
import { Panel } from "@/components/ui/list-tools";
import { Stat } from "@/components/ui/stat";
import { EmptyState, LoadError, SkeletonRows } from "@/components/ui/states";
import { requestJson } from "@/lib/request-json";
import { userMessage } from "@/lib/user-message";

type PlatformStats = {
  totalCompanies: number;
  activeCompanies: number;
  totalRevenue: number;
  totalVisitors: number;
  todayVisitors: number;
  totalGuards: number;
  pendingVisitors: number;
  insideVisitors: number;
  topCompanies: { id: string; name: string; logo_url: string | null; visitors: number }[];
};

export default function SuperadminOverview() {
  const [stats, setStats] = useState<PlatformStats | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [retrying, setRetrying] = useState(false);

  const load = useCallback(async () => {
    setRetrying(true);
    try {
      setStats(
        await requestJson<PlatformStats>(
          "/api/superadmin/stats",
          "The platform numbers could not be loaded."
        )
      );
      setError(null);
    } catch (caught) {
      setError(userMessage(caught, "The platform numbers could not be loaded."));
    } finally {
      setRetrying(false);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => void load(), 0);
    return () => clearTimeout(timer);
  }, [load]);

  const count = (value: number | undefined) =>
    value === undefined ? null : Number(value).toLocaleString();
  const top = stats?.topCompanies ?? [];
  const most = Math.max(...top.map((company) => company.visitors), 1);

  return (
    <>
      <PageHeader
        sectionLabel="Platform"
        title="Overview"
        description="Companies, visitors and payments across the whole platform."
      />

      {error && (
        <LoadError
          title="Numbers not loaded"
          message={error}
          onRetry={() => void load()}
          retrying={retrying}
        />
      )}

      <section aria-label="Totals" aria-busy={!stats && !error}>
        <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          <Stat
            label="Payments received"
            value={stats ? `KES ${count(stats.totalRevenue)}` : null}
            note="Since the start"
            icon={Banknote}
          />
          <Stat
            label="Companies"
            value={count(stats?.totalCompanies)}
            note={stats ? `${count(stats.activeCompanies)} not locked` : undefined}
            icon={Building2}
          />
          <Stat label="Guards" value={count(stats?.totalGuards)} icon={ShieldCheck} />
          <Stat
            label="Visitors"
            value={count(stats?.totalVisitors)}
            note="Since the start"
            icon={Users}
          />
        </div>
      </section>

      <section aria-label="Visitors right now">
        <div className="grid grid-cols-3 gap-3 sm:gap-4">
          <Stat label="Visitors today" value={count(stats?.todayVisitors)} />
          <Stat
            label="Waiting at gates"
            value={count(stats?.pendingVisitors)}
            alert={Boolean(stats?.pendingVisitors)}
          />
          <Stat label="Inside now" value={count(stats?.insideVisitors)} />
        </div>
      </section>

      {(stats || !error) && (
        <Panel title="Busiest companies" description="By number of visitors since the start.">
          {!stats ? (
            <SkeletonRows label="Loading companies" />
          ) : top.length === 0 ? (
            <EmptyState
              icon={TrendingUp}
              title="No companies yet"
              description="Companies appear here once they are added."
            />
          ) : (
            <ol className="m-0 list-none divide-y divide-[#DCE2EA] p-0">
              {top.map((company, index) => (
                <li key={company.id} className="flex items-center gap-3 px-4 py-3 sm:px-6">
                  <span className="w-5 shrink-0 text-center text-sm font-bold tabular-nums text-[#4A5B70]">
                    {index + 1}
                  </span>
                  <CompanyLogo src={company.logo_url} name={company.name} size={32} />
                  <div className="min-w-0 flex-1">
                    <p className="m-0 truncate text-sm font-semibold text-[#0D2842]">
                      {company.name}
                    </p>
                    <div aria-hidden="true" className="mt-1.5 h-1.5 rounded-full bg-[#E8EEF4]">
                      <div
                        className="h-full rounded-full bg-[#0A6A90]"
                        style={{ width: `${(company.visitors / most) * 100}%` }}
                      />
                    </div>
                  </div>
                  <span className="shrink-0 text-sm font-bold tabular-nums text-[#0D2842]">
                    {count(company.visitors)}
                    <span className="sr-only"> visitors</span>
                  </span>
                </li>
              ))}
            </ol>
          )}
        </Panel>
      )}
    </>
  );
}
