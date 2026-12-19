"use client";

import { Fragment, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Eye, EyeOff, Users, UserCheck, Clock, QrCode, RefreshCw } from "lucide-react";
import { useCompanyProfile } from "@/hooks/useCompanyProfile";
import { PageHeader } from "@/components/PageHeader";
import { Button } from "@/components/ui/button";
import { useVisitorMetrics, type VisitorRow } from "@/hooks/useVisitorMetrics";

function formatDateTime(value?: string | null): string {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
}

function formatValue(value: unknown): string {
  if (value === null || value === undefined) return "—";
  if (typeof value === "string") return value.trim() === "" ? "—" : value;
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (typeof value === "object") {
    try {
      const json = JSON.stringify(value);
      return json && json !== "[]" && json !== "{}" ? json : "—";
    } catch {
      return "—";
    }
  }
  return String(value);
}

function getCustomDataEntries(customData?: Record<string, unknown> | null): [string, unknown][] {
  if (!customData || typeof customData !== "object") return [];
  return Object.entries(customData);
}

function maskValue(value?: string | null, last4Override?: string | null): string {
  if (!value) return "—";
  const digits = (last4Override || value).replace(/\D/g, "");
  const last4 = digits.slice(-4);
  if (last4) return `•••• ${last4}`;
  const trimmed = value.trim();
  if (trimmed.length <= 2) return "••";
  return `••${trimmed.slice(-2)}`;
}

function VisitorStatusBadge({ visitor }: { visitor: VisitorRow }) {
  const isCheckedOut =
    Boolean(visitor.checked_out_at) || (visitor.status || "").toLowerCase() === "checked_out";

  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-semibold ${
        isCheckedOut
          ? "bg-[#E8EEF4] text-[#4A5B70]"
          : "bg-[#FFF4EB] text-[#B4500A] border border-[#F68220]/30"
      }`}
    >
      {isCheckedOut ? "Checked Out" : "On-Site"}
    </span>
  );
}

function DetailField({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="rounded-lg border border-[#DCE2EA] bg-[#FAFBFC] p-3">
      <dt className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#4A5B70]">{label}</dt>
      <dd className={`mt-1 text-sm text-[#0D2842] ${mono ? "font-mono text-xs break-all" : ""}`}>
        {value || "—"}
      </dd>
    </div>
  );
}

function VisitorDetailsPanel({
  visitor,
  revealed,
  onToggleReveal,
}: {
  visitor: VisitorRow;
  revealed: boolean;
  onToggleReveal: () => void;
}) {
  const entries = getCustomDataEntries(visitor.custom_data);

  return (
    <div className="rounded-xl border border-[#DCE2EA] bg-white p-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#0A6A90]">
            Visitor details
          </p>
          <p className="mt-1 text-base font-bold text-[#0D2842]">{visitor.name || "Unnamed Visitor"}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <VisitorStatusBadge visitor={visitor} />
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onToggleReveal}
            aria-pressed={revealed}
          >
            {revealed ? <EyeOff className="mr-2 h-4 w-4" /> : <Eye className="mr-2 h-4 w-4" />}
            {revealed ? "Hide PII" : "Reveal phone & ID"}
          </Button>
        </div>
      </div>

      <dl className="mt-4 grid gap-3 sm:grid-cols-2">
        <DetailField
          label="Phone"
          value={revealed ? visitor.phone || "—" : maskValue(visitor.phone, visitor.phone_last4)}
        />
        <DetailField
          label="ID Number"
          value={revealed ? visitor.id_number || "—" : maskValue(visitor.id_number, visitor.id_number_last4)}
        />
        <DetailField label="Host" value={visitor.host_name || "—"} />
        <DetailField label="Purpose" value={visitor.purpose || "—"} />
      </dl>

      <div className="mt-4">
        <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#4A5B70]">
          Custom data
        </p>
        {entries.length === 0 ? (
          <p className="rounded-lg border border-dashed border-[#C3CCD8] bg-[#FAFBFC] px-4 py-6 text-center text-sm text-[#4A5B70]">
            No custom data recorded for this visitor.
          </p>
        ) : (
          <dl className="grid gap-3 sm:grid-cols-2">
            {entries.map(([key, value]) => (
              <div key={key} className="rounded-lg border border-[#DCE2EA] bg-[#FAFBFC] p-3">
                <dt className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#4A5B70]">
                  {key}
                </dt>
                <dd className="mt-1 break-words text-sm text-[#0D2842]">{formatValue(value)}</dd>
              </div>
            ))}
          </dl>
        )}
      </div>
    </div>
  );
}

export default function AdminDashboard() {
  const { company, companyId, isLocked, loading: profileLoading, error: profileError } = useCompanyProfile();

  const isLockedRef = useRef(isLocked);
  useEffect(() => {
    isLockedRef.current = isLocked;
  }, [isLocked]);

  const { visitors, activeInsideCount, lifetimeCount, loading, reload, error: metricsError } =
    useVisitorMetrics(companyId);

  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [revealedId, setRevealedId] = useState<string | null>(null);

  const loadError = profileError ?? metricsError;

  const customFieldLogsCount = visitors.filter((v) =>
    Object.values(v.custom_data || {}).some(
      (value) =>
        typeof value === "string"
          ? value.trim() !== ""
          : value != null && String(value).trim() !== ""
    )
  ).length;

  const toggleDetails = (id: string) => {
    if (expandedId === id) {
      setExpandedId(null);
      setRevealedId(null);
      return;
    }
    setExpandedId(id);
    setRevealedId(null);
  };

  const toggleReveal = (id: string) => {
    setRevealedId((current) => (current === id ? null : id));
  };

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
              onClick={() => { if (companyId) void reload(companyId); }}
              disabled={!companyId || loading}
              className="h-10 px-4 rounded-lg border-white/25 bg-white/10 text-white hover:bg-white/15 hover:text-white cursor-pointer"
            >
              <RefreshCw className={`w-4 h-4 mr-2 text-[#F68220] ${loading ? "animate-spin" : ""}`} />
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

      {loadError && (
        <div
          role="alert"
          className="rounded-[12px] border border-red-300 bg-red-50 px-5 py-4 text-sm text-red-800"
        >
          <p className="m-0 font-semibold">Unable to load dashboard data</p>
          <p className="m-0 mt-1">{loadError}</p>
        </div>
      )}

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

        {loading && visitors.length === 0 ? (
          <p className="m-0 text-sm text-[#4A5B70]">Loading visitor logs...</p>
        ) : visitors.length === 0 ? (
          <p className="m-0 text-sm text-[#4A5B70]">
            No visitor check-ins recorded for this facility yet.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[980px] text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-[#DCE2EA] text-[11px] font-semibold uppercase tracking-[0.12em] text-[#4A5B70]">
                  <th className="py-2.5 pr-4">Visitor</th>
                  <th className="py-2.5 pr-4">Phone</th>
                  <th className="py-2.5 pr-4">ID Number</th>
                  <th className="py-2.5 pr-4">Host</th>
                  <th className="py-2.5">Check-In</th>
                  <th className="py-2.5">Check-Out</th>
                  <th className="py-2.5 pr-4">Status</th>
                  <th className="py-2.5 text-right">More info</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DCE2EA]">
                {visitors.map((visitor) => {
                  const isExpanded = expandedId === visitor.id;

                  return (
                    <Fragment key={visitor.id}>
                      <tr className="text-[#26384D]">
                        <td className="py-3 pr-4 font-semibold text-[#0D2842]">
                          {visitor.name || "Unnamed Visitor"}
                        </td>
                        <td className="py-3 pr-4 text-[#4A5B70]">
                          {maskValue(visitor.phone, visitor.phone_last4)}
                        </td>
                        <td className="py-3 pr-4 text-[#4A5B70]">
                          {maskValue(visitor.id_number, visitor.id_number_last4)}
                        </td>
                        <td className="py-3 pr-4 text-[#4A5B70]">{visitor.host_name || "—"}</td>
                        <td className="py-3 pr-4 font-mono text-xs text-[#4A5B70]">
                          {formatDateTime(visitor.checked_in_at)}
                        </td>
                        <td className="py-3 pr-4 font-mono text-xs text-[#4A5B70]">
                          {formatDateTime(visitor.checked_out_at)}
                        </td>
                        <td className="py-3 pr-4">
                          <VisitorStatusBadge visitor={visitor} />
                        </td>
                        <td className="py-3 text-right">
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => toggleDetails(visitor.id)}
                            aria-expanded={isExpanded}
                            aria-controls={`visitor-details-${visitor.id}`}
                            className="text-[#0A6A90] hover:text-[#0A7BA7]"
                          >
                            {isExpanded ? "Hide details" : "More info"}
                          </Button>
                        </td>
                      </tr>
                      {isExpanded && (
                        <tr className="bg-[#F8FAFC]">
                          <td
                            id={`visitor-details-${visitor.id}`}
                            colSpan={8}
                            className="px-4 py-4"
                          >
                            <VisitorDetailsPanel
                              visitor={visitor}
                              revealed={revealedId === visitor.id}
                              onToggleReveal={() => toggleReveal(visitor.id)}
                            />
                          </td>
                        </tr>
                      )}
                    </Fragment>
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