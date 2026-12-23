"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Clock, Eye, EyeOff, QrCode, RefreshCw, Search, UserCheck, Users } from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
import { ActionButton, actionButtonClass } from "@/components/ui/action-button";
import { controlClass } from "@/components/ui/field";
import { Panel, SearchField, StatusBadge } from "@/components/ui/list-tools";
import { Stat } from "@/components/ui/stat";
import { EmptyState, LoadError, SkeletonRows } from "@/components/ui/states";
import { useCompanyProfile } from "@/hooks/useCompanyProfile";
import { useVisitorMetrics, type VisitorRow } from "@/hooks/useVisitorMetrics";
import { userMessage } from "@/lib/user-message";
import { cn } from "@/lib/utils";
import { kenyaDayStart } from "@/lib/visitors/dates";

const MAX_VISIBLE_LOGS = 50;

type VisitorState = "waiting" | "on_site" | "checked_out" | "no_entry";
type CustomFilter = "all" | "with_custom" | "no_custom";

const STATE = {
  waiting: { tone: "waiting", label: "Waiting" },
  on_site: { tone: "good", label: "Inside" },
  checked_out: { tone: "neutral", label: "Left" },
  /** Registered and never let in. */
  no_entry: { tone: "neutral", label: "Did not enter" },
} as const;

function formatDateTime(value?: string | null): string {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString("en-GB", {
        day: "numeric",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      });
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

function hasCustomData(visitor: VisitorRow): boolean {
  return Object.values(visitor.custom_data || {}).some((value) =>
    typeof value === "string"
      ? value.trim() !== ""
      : value != null && String(value).trim() !== ""
  );
}

function getVisitorState(visitor: VisitorRow): VisitorState {
  if (visitor.status === "checked_in") return "on_site";
  if (visitor.checked_in_at) return "checked_out";
  const fromToday = getTimestampMs(visitor.created_at) >= kenyaDayStart().getTime();
  return visitor.status === "pending" && fromToday ? "waiting" : "no_entry";
}

function getTimestampMs(value?: string | null): number {
  if (!value) return 0;
  const ms = new Date(value).getTime();
  return Number.isNaN(ms) ? 0 : ms;
}

function maskValue(value?: string | null): string {
  if (!value) return "—";
  const digits = value.replace(/\D/g, "");
  const last4 = digits.slice(-4);
  if (last4) return `•••• ${last4}`;
  const trimmed = value.trim();
  if (trimmed.length <= 2) return "••";
  return `••${trimmed.slice(-2)}`;
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-[#4A5B70]">{label}</dt>
      <dd className="m-0 mt-0.5 break-words text-sm font-medium text-[#0D2842]">{value}</dd>
    </div>
  );
}

function VisitorItem({
  visitor,
  open,
  onToggle,
  fieldLabels,
}: {
  visitor: VisitorRow;
  open: boolean;
  onToggle: () => void;
  fieldLabels: Record<string, string>;
}) {
  const [revealed, setRevealed] = useState(false);
  const state = STATE[getVisitorState(visitor)];
  const name = visitor.name || "Unnamed visitor";
  const detailsId = `visitor-details-${visitor.id}`;
  const show = (value?: string | null) => (revealed ? value || "—" : maskValue(value));

  return (
    <li className="px-4 py-3 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div className="min-w-0 flex-1 basis-56">
          <p className="m-0 flex flex-wrap items-center gap-x-2.5 gap-y-1">
            <span className="min-w-0 break-words font-bold text-[#0D2842]">{name}</span>
            <StatusBadge tone={state.tone}>{state.label}</StatusBadge>
          </p>
          <p className="m-0 mt-1 text-sm text-[#4A5B70]">
            {[
              visitor.host_name ? `Host ${visitor.host_name}` : null,
              visitor.checked_in_at
                ? `In ${formatDateTime(visitor.checked_in_at)}`
                : `Registered ${formatDateTime(visitor.created_at)}`,
              visitor.checked_in_at && visitor.checked_out_at
                ? `Out ${formatDateTime(visitor.checked_out_at)}` : null,
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
          <p className="m-0 mt-0.5 break-words text-sm text-[#4A5B70]">
            Gate: <span className="font-semibold">{visitor.gate_name ?? "Unassigned"}</span>
          </p>
        </div>
        <ActionButton
          tone="secondary"
          size="sm"
          onClick={() => {
            setRevealed(false);
            onToggle();
          }}
          aria-expanded={open}
          aria-controls={detailsId}
          aria-label={`${open ? "Hide" : "Show"} details of ${name}`}
        >
          {open ? "Hide" : "Details"}
        </ActionButton>
      </div>
      <div id={detailsId} hidden={!open} className="mt-3 rounded-xl bg-[#F5F7FA] p-4">
        <dl className="m-0 grid grid-cols-1 gap-4 min-[420px]:grid-cols-2 lg:grid-cols-4">
          <Detail label="Phone" value={show(visitor.phone)} />
          <Detail label="ID number" value={show(visitor.id_number)} />
          <Detail label="Purpose" value={visitor.purpose || "—"} />
          <Detail label="Vehicle" value={visitor.vehicle_reg || "—"} />
          {getCustomDataEntries(visitor.custom_data).map(([key, value]) => (
            <Detail key={key} label={fieldLabels[key] ?? key} value={formatValue(value)} />
          ))}
        </dl>
        <ActionButton
          tone="secondary"
          size="sm"
          className="mt-4"
          aria-pressed={revealed}
          onClick={() => setRevealed((current) => !current)}
        >
          {revealed ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
          {revealed ? "Hide phone and ID" : "Show full phone and ID"}
        </ActionButton>
      </div>
    </li>
  );
}

export default function AdminDashboard() {
  const { company, companyId, lock } = useCompanyProfile();
  const { visitors, activeInsideCount, waitingCount, lifetimeCount, loading, reload, error } =
    useVisitorMetrics(companyId, lock !== null);

  const [refreshing, setRefreshing] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | VisitorState>("all");
  const [customFilter, setCustomFilter] = useState<CustomFilter>("all");

  // After a failed first load there are no figures, which is not the same as zero.
  const known = !loading && !(error && visitors.length === 0 && lifetimeCount === 0);

  const fieldLabels = useMemo(
    () => Object.fromEntries((company?.custom_fields ?? []).map((field) => [field.id, field.label])),
    [company?.custom_fields]
  );

  const sortedAndFilteredVisitors = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    const sorted = [...visitors].sort((a, b) => {
      const aTime = getTimestampMs(
        a.checked_in_at || a.created_at
      );
      const bTime = getTimestampMs(
        b.checked_in_at || b.created_at
      );
      return bTime - aTime;
    });

    return sorted.filter((visitor) => {
      const state = getVisitorState(visitor);

      if (statusFilter !== "all" && state !== statusFilter) return false;

      const hasCustom = hasCustomData(visitor);
      if (customFilter === "with_custom" && !hasCustom) return false;
      if (customFilter === "no_custom" && hasCustom) return false;

      if (!q) return true;
      const haystack = [
        visitor.name,
        visitor.host_name,
        visitor.gate_name,
        visitor.purpose,
        visitor.phone?.slice(-4),
        visitor.id_number?.slice(-4),
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();

      return haystack.includes(q);
    });
  }, [visitors, searchQuery, statusFilter, customFilter]);

  const visibleVisitors = useMemo(
    () => sortedAndFilteredVisitors.slice(0, MAX_VISIBLE_LOGS),
    [sortedAndFilteredVisitors]
  );

  const hasActiveFilters =
    searchQuery.trim() !== "" || statusFilter !== "all" || customFilter !== "all";

  const resetFilters = () => {
    setSearchQuery("");
    setStatusFilter("all");
    setCustomFilter("all");
  };

  const refresh = async () => {
    setRefreshing(true);
    await reload();
    setRefreshing(false);
  };

  return (
    <>
      <PageHeader
        sectionLabel="Overview"
        title={company?.name || "Your building"}
        description="Who is inside now, and everyone who came before."
        actions={
          <>
            <ActionButton
              tone="onDark"
              onClick={() => void refresh()}
              disabled={!companyId || loading}
              busy={refreshing}
              busyLabel="Refreshing..."
            >
              <RefreshCw aria-hidden="true" /> Refresh
            </ActionButton>
            <Link href="/dashboard/company-admin/qr" className={actionButtonClass("accent")}>
              <QrCode aria-hidden="true" /> Gate posters
            </Link>
          </>
        }
      />

      {error && (
        <LoadError
          title="The visitor log is not up to date"
          message={userMessage(error, "Visitors could not be loaded.")}
          onRetry={() => void refresh()}
          retrying={refreshing}
        />
      )}

      <div className="grid grid-cols-3 gap-2.5 sm:gap-4">
        <Stat label="Inside now" value={known ? activeInsideCount : null} icon={UserCheck} />
        <Stat label="Waiting" value={known ? waitingCount : null} icon={Clock} alert />
        <Stat label="All visitors" value={known ? lifetimeCount : null} icon={Users} />
      </div>

      <Panel
        title="Visitor log"
        description={
          known && visitors.length > 0
            ? `Newest first. Showing ${visibleVisitors.length} of ${sortedAndFilteredVisitors.length}.`
            : undefined
        }
        tools={
          <Link
            href="/dashboard/company-admin/rules"
            className={actionButtonClass("secondary", "sm")}
          >
            Change what visitors are asked
          </Link>
        }
      >
        {visitors.length > 0 && (
          <div className="flex flex-col gap-3 border-b border-[#DCE2EA] px-4 py-3 sm:px-6 md:flex-row">
            <SearchField
              id="log-search"
              label="Search the visitor log"
              placeholder="Name, host, gate, last 4 digits"
              value={searchQuery}
              onChange={setSearchQuery}
              className="flex-1"
            />
            <div className="grid grid-cols-2 gap-2.5">
              <select
                value={statusFilter}
                onChange={(event) => setStatusFilter(event.target.value as "all" | VisitorState)}
                aria-label="Filter by status"
                className={cn(controlClass, "h-11 text-sm")}
              >
                <option value="all">Any status</option>
                <option value="waiting">Waiting</option>
                <option value="on_site">Inside</option>
                <option value="checked_out">Left</option>
                <option value="no_entry">Did not enter</option>
              </select>
              <select
                value={customFilter}
                onChange={(event) => setCustomFilter(event.target.value as CustomFilter)}
                aria-label="Filter by answers to your own questions"
                className={cn(controlClass, "h-11 text-sm")}
              >
                <option value="all">Any answers</option>
                <option value="with_custom">With extra answers</option>
                <option value="no_custom">Without extra answers</option>
              </select>
            </div>
          </div>
        )}

        {loading && visitors.length === 0 ? (
          <SkeletonRows label="Loading the visitor log" />
        ) : !known ? (
          <p className="m-0 px-4 py-10 text-center text-sm text-[#4A5B70]">
            The log appears here once it has loaded.
          </p>
        ) : visitors.length === 0 ? (
          <EmptyState
            icon={Users}
            title="No visitors yet"
            description="Print the gate posters or add a guard to start registering visitors."
          />
        ) : visibleVisitors.length === 0 ? (
          <EmptyState
            icon={Search}
            title="No visitor matches"
            action={
              hasActiveFilters ? (
                <ActionButton tone="secondary" onClick={resetFilters}>
                  Clear search and filters
                </ActionButton>
              ) : undefined
            }
          />
        ) : (
          <ul className="m-0 list-none divide-y divide-[#DCE2EA] p-0">
            {visibleVisitors.map((visitor) => (
              <VisitorItem
                key={visitor.id}
                visitor={visitor}
                fieldLabels={fieldLabels}
                open={expandedId === visitor.id}
                onToggle={() =>
                  setExpandedId((current) => (current === visitor.id ? null : visitor.id))
                }
              />
            ))}
          </ul>
        )}
      </Panel>
    </>
  );
}
