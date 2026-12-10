"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Users, UserCheck, Clock, QrCode, RefreshCw } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { useCompanyProfile } from "@/hooks/useCompanyProfile";
import { DashboardShell } from "@/components/DashboardShell";
import { PageHeader } from "@/components/PageHeader";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";

interface VisitorRow {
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

function hasNonEmptyCustomField(customFields: Record<string, unknown> | null | undefined): boolean {
  if (!customFields || typeof customFields !== "object") return false;
  return Object.values(customFields).some((value) =>
    typeof value === "string" ? value.trim() !== "" : value != null && String(value).trim() !== ""
  );
}

export default function AdminDashboard() {
  const { toast } = useToast();
  const { company, companyId, isLocked, loading: profileLoading } = useCompanyProfile();

  const isLockedRef = useRef(isLocked);
  useEffect(() => {
    isLockedRef.current = isLocked;
  }, [isLocked]);

  const [visitors, setVisitors] = useState<VisitorRow[]>([]);
  const [lifetimeCount, setLifetimeCount] = useState<number>(0);
  const [loadingMetrics, setLoadingMetrics] = useState<boolean>(false);

  const loadVisitorMetrics = useCallback(async (targetCompanyId: string) => {
    setLoadingMetrics(true);
    try {
      const [visitorRes, lifetimeRes] = await Promise.all([
        supabase
          .from("visitors")
          .select("*")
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
    } catch (err: unknown) {
      toast({
        type: "error",
        title: "Failed to load visitor logs",
        description: err instanceof Error ? err.message : "Could not fetch visitor records.",
      });
    } finally {
      setLoadingMetrics(false);
    }
  }, [toast]);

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

  const customFieldLogsCount = visitors.filter((v) =>
    hasNonEmptyCustomField(v.custom_fields)
  ).length;

  return (
    <>
      <PageHeader
        sectionLabel="ADMIN OVERVIEW"
        title={company?.name ? `${company.name} Dashboard` : "Facility Dashboard"}
        description="Monitor live gate check-ins, pass generation, and building visitor records."
        actions={
          <>
            <Button
              type="button"
              variant="outline"
              onClick={() => companyId && void loadVisitorMetrics(companyId)}
              disabled={!companyId || loadingMetrics}
              className="h-10 px-4 rounded-lg border-white/25 bg-white/10 text-white hover:bg-white/15 hover:text-white cursor-pointer"
            >
              <RefreshCw className={`w-4 h-4 mr-2 text-[#F68220] ${loadingMetrics ? "animate-spin" : ""}`} />
              Refresh
            </Button>
            <Button
              asChild
              className="h-10 px-4 rounded-lg bg-[#F68220] text-[#0D2842] font-bold hover:bg-[#ff9338]"
            >
              <Link href="/dashboard/company-admin/qr">
                <QrCode className="w-4 h-4 mr-2" />
                Gate QR &amp; Passes
              </Link>
            </Button>
          </>
        }
      />

      {/* KPI Summary Row */}
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-5">
        <div className="rounded-[12px] bg-[#FFFFFF] border border-[#DCE2EA] border-l-4 border-l-[#0A6A90] p-5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#4A5B70]">
              Currently On-Site
            </span>
            <UserCheck className="w-4 h-4 text-[#0A6A90]" />
          </div>
          <p className="m-0 mt-2 text-3xl font-bold font-mono text-[#0D2842]">
            {profileLoading ? "—" : activeInsideCount}
          </p>
        </div>

        <div className="rounded-[12px] bg-[#FFFFFF] border border-[#DCE2EA] border-l-4 border-l-[#F68220] p-5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#4A5B70]">
              Lifetime Visitors
            </span>
            <Users className="w-4 h-4 text-[#F68220]" />
          </div>
          <p className="m-0 mt-2 text-3xl font-bold font-mono text-[#0D2842]">
            {profileLoading ? "—" : lifetimeCount}
          </p>
        </div>

        <div className="rounded-[12px] bg-[#FFFFFF] border border-[#DCE2EA] border-l-4 border-l-[#0D2842] p-5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#4A5B70]">
              Custom Rule Entries
            </span>
            <Clock className="w-4 h-4 text-[#0D2842]" />
          </div>
          <p className="m-0 mt-2 text-3xl font-bold font-mono text-[#0D2842]">
            {profileLoading ? "—" : customFieldLogsCount}
          </p>
        </div>
      </section>

      {/* Recent Visitor Logs */}
      <section className="rounded-[12px] bg-[#FFFFFF] border border-[#DCE2EA] border-t-4 border-t-[#0A6A90] p-6">
        <div className="flex items-center justify-between gap-4 border-b border-[#DCE2EA] pb-4 mb-4">
          <div>
            <p className="m-0 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#0A6A90]">
              RECENT ACTIVITY
            </p>
            <h2 className="m-0 mt-1 text-lg font-bold text-[#0D2842]">Recent Visitor Logs</h2>
          </div>
          <Link
            href="/dashboard/company-admin/rules"
            className="text-xs font-semibold text-[#0A6A90] hover:text-[#0A7BA7] underline underline-offset-2"
          >
            Configure entry rules
          </Link>
        </div>

        {loadingMetrics && visitors.length === 0 ? (
          <p className="m-0 text-sm text-[#4A5B70]">Loading visitor logs...</p>
        ) : visitors.length === 0 ? (
          <p className="m-0 text-sm text-[#4A5B70]">
            No visitor check-ins recorded for this facility yet.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-[#DCE2EA] text-[11px] font-semibold uppercase tracking-[0.12em] text-[#4A5B70]">
                  <th className="py-2.5 pr-4">Visitor</th>
                  <th className="py-2.5 pr-4">Purpose</th>
                  <th className="py-2.5 pr-4">Status</th>
                  <th className="py-2.5">Check-In</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DCE2EA]">
                {visitors.map((visitor) => {
                  const displayName = visitor.full_name || visitor.name || "Unnamed Visitor";
                  const isCheckedOut = Boolean(visitor.checked_out_at) || (visitor.status || "").toLowerCase() === "checked_out";
                  return (
                    <tr key={visitor.id} className="text-[#26384D]">
                      <td className="py-3 pr-4 font-semibold text-[#0D2842]">{displayName}</td>
                      <td className="py-3 pr-4 text-[#4A5B70]">{visitor.purpose || "—"}</td>
                      <td className="py-3 pr-4">
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-semibold ${
                            isCheckedOut
                              ? "bg-[#E8EEF4] text-[#4A5B70]"
                              : "bg-[#FFF4EB] text-[#B4500A] border border-[#F68220]/30"
                          }`}
                        >
                          {isCheckedOut ? "Checked Out" : "On-Site"}
                        </span>
                      </td>
                      <td className="py-3 font-mono text-xs text-[#4A5B70]">
                        {visitor.checked_in_at
                          ? new Date(visitor.checked_in_at).toLocaleString()
                          : "—"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}