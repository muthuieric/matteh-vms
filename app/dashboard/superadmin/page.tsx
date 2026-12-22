"use client";

import { useEffect, useState } from "react";
import { authedFetch } from "@/lib/client-api";
import { PageHeader } from "@/components/PageHeader";
import {
  Building2,
  ShieldCheck,
  Activity,
  Banknote,
  Loader2,
  Clock,
  LogIn,
  ArrowUpRight,
  Crown,
  TrendingUp,
  CheckCircle2,
  AlertCircle,
} from "lucide-react";

type TopCompany = {
  id: string;
  name: string;
  logo_url: string | null;
  visitors: number;
};

export default function SuperadminOverview() {
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [topCompanies, setTopCompanies] = useState<TopCompany[]>([]);
  const [stats, setStats] = useState({
    totalCompanies: 0,
    activeCompanies: 0,
    totalRevenue: 0,
    totalVisitors: 0,
    todayVisitors: 0,
    totalGuards: 0,
    pendingVisitors: 0,
    insideVisitors: 0,
  });

  useEffect(() => {
    let active = true;
    const fetchGlobalStats = async () => {
      try {
        const res = await authedFetch("/api/superadmin/stats");
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(data.error || "Failed to load global statistics.");
        }
        if (!active) return;

        setStats({
          totalCompanies: Number(data.totalCompanies || 0),
          activeCompanies: Number(data.activeCompanies || 0),
          totalRevenue: Number(data.totalRevenue || 0),
          totalVisitors: Number(data.totalVisitors || 0),
          todayVisitors: Number(data.todayVisitors || 0),
          totalGuards: Number(data.totalGuards || 0),
          pendingVisitors: Number(data.pendingVisitors || 0),
          insideVisitors: Number(data.insideVisitors || 0),
        });
        setTopCompanies(Array.isArray(data.topCompanies) ? data.topCompanies : []);
      } catch (error) {
        if (!active) return;
        setErrorMsg(error instanceof Error ? error.message : "Failed to load global statistics.");
      } finally {
        if (active) setLoading(false);
      }
    };

    void fetchGlobalStats();
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="min-h-screen bg-[#F5F7FA] text-[#26384D] pb-12">
      <PageHeader
        sectionLabel="PLATFORM CONTROL"
        title="Platform Pulse"
        description="Real-time global operations, revenue, and visitor traffic across your VMS network."
      />

      <div className="mx-auto max-w-7xl px-4 md:px-6 lg:px-10 mt-6 md:mt-8 space-y-6 md:space-y-8">
        {errorMsg && (
          <div
            role="alert"
            className="bg-[#FFF4EB] text-[#B4500A] p-4 rounded-[12px] border border-[#F68220]/40 flex items-start gap-3"
          >
            <AlertCircle className="w-5 h-5 mt-0.5 shrink-0 text-[#F68220]" />
            <p className="m-0 font-medium text-sm">{errorMsg}</p>
          </div>
        )}
        {loading ? (
          <div className="flex flex-col items-center justify-center py-28 text-[#4A5B70]">
            <Loader2 className="w-11 h-11 animate-spin mb-4 text-[#0A6A90]" />
            <p className="m-0 font-bold text-xl text-[#0D2842]">Synchronizing Global Data...</p>
            <p className="m-0 text-sm mt-1 text-[#4A5B70]">
              Connecting to platform ledgers and active gates.
            </p>
          </div>
        ) : (
          <div className="space-y-6 md:space-y-8">
            {/* Top Tier: High-Level KPI Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 md:gap-6">
              <div className="rounded-[12px] border border-[#DCE2EA] border-t-4 border-t-[#0A6A90] bg-[#FFFFFF] p-6">
                <div className="flex items-center justify-between mb-3">
                  <p className="m-0 text-[11px] font-semibold text-[#0A6A90] uppercase tracking-[0.12em]">
                    Revenue
                  </p>
                  <Banknote className="w-4 h-4 text-[#0A6A90]" />
                </div>
                <div className="flex items-baseline gap-1.5">
                  <span className="text-xs font-bold text-[#4A5B70] uppercase">KES</span>
                  <span className="text-3xl font-bold font-mono text-[#0A6A90] tracking-tight">
                    {stats.totalRevenue.toLocaleString()}
                  </span>
                </div>
                <p className="m-0 text-xs text-[#4A5B70] mt-2 font-medium">
                  Completed Platform Payments
                </p>
              </div>

              <div className="rounded-[12px] border border-[#DCE2EA] border-t-4 border-t-[#0D2842] bg-[#FFFFFF] p-6">
                <div className="flex items-center justify-between mb-3">
                  <p className="m-0 text-[11px] font-semibold text-[#4A5B70] uppercase tracking-[0.12em]">
                    Clients
                  </p>
                  <Building2 className="w-4 h-4 text-[#0D2842]" />
                </div>
                <div className="text-3xl font-bold font-mono text-[#0D2842] tracking-tight">
                  {stats.totalCompanies}
                </div>
                <div className="flex items-center gap-1.5 mt-2">
                  <span className="w-2 h-2 rounded-full bg-[#0A7BA7]" />
                  <p className="m-0 text-xs text-[#4A5B70] font-medium">
                    {stats.activeCompanies} Active Subscriptions
                  </p>
                </div>
              </div>

              <div className="rounded-[12px] border border-[#DCE2EA] border-t-4 border-t-[#F68220] bg-[#FFFFFF] p-6">
                <div className="flex items-center justify-between mb-3">
                  <p className="m-0 text-[11px] font-semibold text-[#4A5B70] uppercase tracking-[0.12em]">
                    Guards
                  </p>
                  <ShieldCheck className="w-4 h-4 text-[#F68220]" />
                </div>
                <div className="text-3xl font-bold font-mono text-[#0D2842] tracking-tight">
                  {stats.totalGuards}
                </div>
                <p className="m-0 text-xs text-[#4A5B70] mt-2 font-medium">
                  Active Gate Accounts Deployed
                </p>
              </div>

              <div className="rounded-[12px] border border-[#DCE2EA] border-t-4 border-t-[#0A7BA7] bg-[#FFFFFF] p-6">
                <div className="flex items-center justify-between mb-3">
                  <p className="m-0 text-[11px] font-semibold text-[#4A5B70] uppercase tracking-[0.12em]">
                    Lifetime Visitors
                  </p>
                  <Activity className="w-4 h-4 text-[#0A6A90]" />
                </div>
                <div className="text-3xl font-bold font-mono text-[#0D2842] tracking-tight">
                  {stats.totalVisitors.toLocaleString()}
                </div>
                <p className="m-0 text-xs text-[#4A5B70] mt-2 font-medium">
                  Records Processed to Date
                </p>
              </div>
            </div>

            {/* Middle Tier: Leaderboard & Live Traffic Pulse */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 md:gap-6">
              {/* Workspace Leaderboard */}
              <div className="lg:col-span-2 rounded-[12px] border border-[#DCE2EA] bg-[#FFFFFF] overflow-hidden">
                <div className="px-6 py-5 border-b border-[#DCE2EA] flex items-center justify-between gap-3">
                  <div>
                    <p className="m-0 text-[11px] font-semibold tracking-[0.12em] text-[#0A6A90] uppercase">
                      TOP WORKSPACES
                    </p>
                    <h2 className="m-0 mt-1 text-lg font-bold text-[#0D2842] flex items-center gap-2">
                      <TrendingUp className="w-5 h-5 text-[#0A6A90]" /> Workspace Leaderboard
                    </h2>
                    <p className="m-0 mt-1 text-sm text-[#4A5B70]">
                      Most active client buildings by total visitor records.
                    </p>
                  </div>
                  <span className="px-2.5 py-1 bg-[#FFF4EB] border border-[#F68220]/35 rounded-full text-[10px] font-semibold text-[#B4500A] uppercase tracking-[0.12em] shrink-0">
                    Platform Rank
                  </span>
                </div>

                <div className="p-6">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {topCompanies.map((company, index) => {
                      const maxVis = topCompanies[0]?.visitors || 1;
                      const percentage = Math.max((company.visitors / maxVis) * 100, 5);

                      return (
                        <div
                          key={company.id}
                          className="relative p-4 rounded-xl bg-[#FFFFFF] border border-[#DCE2EA] overflow-hidden"
                        >
                          <div
                            className="absolute left-0 top-0 bottom-0 bg-[#E6F4F9]/75 z-0 transition-all duration-700 ease-out"
                            style={{ width: `${percentage}%` }}
                          />

                          <div className="relative z-10 flex justify-between items-center gap-3">
                            <div className="flex items-center gap-3 min-w-0">
                              {company.logo_url ? (
                                <img
                                  src={company.logo_url}
                                  alt={`${company.name} logo`}
                                  className="w-7 h-7 rounded-lg object-cover border border-[#DCE2EA] bg-white shrink-0"
                                />
                              ) : (
                                <div className="w-7 h-7 bg-[#0D2842] rounded-lg flex items-center justify-center text-[#F68220] font-bold text-xs shrink-0">
                                  {company.name?.[0] || "V"}
                                </div>
                              )}
                              {index === 0 ? (
                                <Crown className="text-[#F68220] w-4 h-4 shrink-0" />
                              ) : (
                                <span className="w-4 text-center font-bold font-mono text-[#4A5B70] text-xs shrink-0">
                                  {index + 1}
                                </span>
                              )}
                              <span className="font-bold text-[#0D2842] text-sm truncate">
                                {company.name}
                              </span>
                            </div>

                            <div className="text-right shrink-0">
                              <div className="font-bold font-mono text-[#0A6A90] text-lg leading-none">
                                {company.visitors.toLocaleString()}
                              </div>
                              <p className="m-0 text-[10px] font-semibold text-[#4A5B70] uppercase mt-1 tracking-wider">
                                Visits
                              </p>
                            </div>
                          </div>
                        </div>
                      );
                    })}

                    {topCompanies.length === 0 && (
                      <div className="col-span-2 py-10 text-center text-[#4A5B70]">
                        No visitor data accumulated yet.
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Live Global Pulse */}
              <div className="rounded-[12px] border border-[#DCE2EA] bg-[#FFFFFF] overflow-hidden flex flex-col">
                <div className="px-6 py-5 border-b border-[#DCE2EA]">
                  <p className="m-0 text-[11px] font-semibold tracking-[0.12em] text-[#0A6A90] uppercase">
                    TRAFFIC FLOW
                  </p>
                  <h2 className="m-0 mt-1 text-lg font-bold text-[#0D2842] flex items-center gap-2">
                    <Activity className="w-5 h-5 text-[#0A6A90]" /> Global Pulse
                  </h2>
                  <p className="m-0 mt-1 text-sm text-[#4A5B70]">
                    Real-time entrance status across all gates.
                  </p>
                </div>

                <div className="p-6 flex-1 flex flex-col justify-between gap-4">
                  <div className="flex items-center justify-between p-4 bg-[#FFF4EB] rounded-xl border border-[#F68220]/35">
                    <div className="space-y-1">
                      <p className="m-0 text-[11px] font-semibold text-[#B4500A] uppercase tracking-[0.12em] flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5 text-[#F68220]" /> Pending at Gates
                      </p>
                      <p className="m-0 text-3xl font-bold font-mono text-[#0D2842]">
                        {stats.pendingVisitors.toLocaleString()}
                      </p>
                    </div>
                    <div className="w-11 h-11 bg-[#FFFFFF] border border-[#F68220]/25 rounded-xl flex items-center justify-center text-[#F68220]">
                      <ArrowUpRight className="w-5 h-5" />
                    </div>
                  </div>

                  <div className="flex items-center justify-between p-4 bg-[#E6F4F9] rounded-xl border border-[#0A7BA7]/30">
                    <div className="space-y-1">
                      <p className="m-0 text-[11px] font-semibold text-[#0A6A90] uppercase tracking-[0.12em] flex items-center gap-1.5">
                        <LogIn className="w-3.5 h-3.5 text-[#0A6A90]" /> Currently Inside
                      </p>
                      <p className="m-0 text-3xl font-bold font-mono text-[#0D2842]">
                        {stats.insideVisitors.toLocaleString()}
                      </p>
                    </div>
                    <div className="w-11 h-11 bg-[#FFFFFF] border border-[#0A7BA7]/25 rounded-xl flex items-center justify-center text-[#0A6A90]">
                      <CheckCircle2 className="w-5 h-5" />
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-4 border-t border-[#DCE2EA]">
                    <div className="text-center flex-1">
                      <p className="m-0 text-[10px] font-semibold text-[#4A5B70] uppercase tracking-wider">
                        Today&apos;s Check-ins
                      </p>
                      <p className="m-0 mt-1 text-xl font-bold font-mono text-[#0D2842]">
                        {stats.todayVisitors.toLocaleString()}
                      </p>
                    </div>
                    <div className="w-px h-8 bg-[#DCE2EA] mx-3" />
                    <div className="text-center flex-1">
                      <p className="m-0 text-[10px] font-semibold text-[#4A5B70] uppercase tracking-wider">
                        Avg Daily Revenue
                      </p>
                      <p className="m-0 mt-1 text-xl font-bold font-mono text-[#0A6A90]">
                        KES {Math.round(stats.totalRevenue / 30).toLocaleString()}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}