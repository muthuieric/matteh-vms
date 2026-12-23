"use client";

import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, MessageSquare, Play, RefreshCw } from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
import { ActionButton } from "@/components/ui/action-button";
import { FilterButtons, Panel, SearchField, StatusBadge } from "@/components/ui/list-tools";
import { EmptyState, LoadError, SkeletonRows } from "@/components/ui/states";
import { useAction } from "@/hooks/useAction";
import { requestJson } from "@/lib/request-json";
import { userMessage } from "@/lib/user-message";

type Ticket = {
  id: string;
  subject: string;
  description: string;
  status: "pending" | "in_progress" | "resolved";
  created_at: string;
  companies: { name: string } | null;
};

const STATUS = {
  pending: { tone: "waiting", label: "New" },
  in_progress: { tone: "good", label: "In progress" },
  resolved: { tone: "neutral", label: "Resolved" },
} as const;

const FILTERS = [
  { value: "all", label: "All" },
  { value: "pending", label: "New" },
  { value: "in_progress", label: "In progress" },
  { value: "resolved", label: "Resolved" },
] as const;

export default function SuperadminSupportPage() {
  const { busy, run } = useAction();
  const [tickets, setTickets] = useState<Ticket[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<(typeof FILTERS)[number]["value"]>("all");

  const load = useCallback(async () => {
    setRefreshing(true);
    try {
      const { data } = await requestJson<{ data: Ticket[] }>(
        "/api/support?all=true",
        "Support requests could not be loaded."
      );
      setTickets(data);
      setLoadError(null);
    } catch (error) {
      setLoadError(userMessage(error, "Support requests could not be loaded."));
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => void load(), 0);
    return () => clearTimeout(timer);
  }, [load]);

  const setStatus = (ticket: Ticket, status: Ticket["status"]) =>
    run(
      `${ticket.id}:${status}`,
      async () => {
        await requestJson("/api/support", "The request was not updated.", {
          method: "PATCH",
          body: { id: ticket.id, status },
        });
        setTickets(
          (current) => current?.map((t) => (t.id === ticket.id ? { ...t, status } : t)) ?? null
        );
      },
      { success: `Marked as ${STATUS[status].label.toLowerCase()}`, failure: "Request not updated" }
    );

  const query = search.trim().toLowerCase();
  const shown = (tickets ?? []).filter(
    (ticket) =>
      (filter === "all" || ticket.status === filter) &&
      [ticket.subject, ticket.description, ticket.companies?.name ?? ""].some((text) =>
        text.toLowerCase().includes(query)
      )
  );

  return (
    <>
      <PageHeader
        sectionLabel="Platform"
        title="Support requests"
        description="What companies asked for. They see the status you set here."
        actions={
          <ActionButton
            tone="onDark"
            onClick={() => void load()}
            busy={refreshing}
            busyLabel="Refreshing..."
          >
            <RefreshCw aria-hidden="true" /> Refresh
          </ActionButton>
        }
      />

      {loadError && (
        <LoadError
          title={tickets ? "This list may be out of date" : "Requests are not loaded"}
          message={loadError}
          onRetry={() => void load()}
          retrying={refreshing}
        />
      )}

      {(tickets || !loadError) && (
        <Panel
          title="All requests"
          description={tickets ? `${shown.length} of ${tickets.length} shown` : undefined}
          tools={
            <>
              <SearchField
                id="ticket-search"
                label="Search requests or companies"
                value={search}
                onChange={setSearch}
                className="sm:w-72"
              />
              <FilterButtons
                label="Show requests"
                options={FILTERS}
                value={filter}
                onChange={setFilter}
              />
            </>
          }
        >
          {!tickets ? (
            <SkeletonRows label="Loading support requests" />
          ) : shown.length === 0 ? (
            <EmptyState
              icon={MessageSquare}
              title={tickets.length === 0 ? "No requests yet" : "No request matches"}
              description={
                tickets.length === 0
                  ? "Requests from companies appear here."
                  : "Try other words or choose All."
              }
            />
          ) : (
            <ul className="m-0 list-none divide-y divide-[#DCE2EA] p-0">
              {shown.map((ticket) => (
                <li
                  key={ticket.id}
                  className="flex flex-col gap-3 px-4 py-4 sm:px-6 lg:flex-row lg:items-start lg:justify-between lg:gap-6"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="m-0 min-w-0 break-words text-base font-bold text-[#0D2842]">
                        {ticket.subject}
                      </h3>
                      <StatusBadge tone={STATUS[ticket.status].tone}>
                        {STATUS[ticket.status].label}
                      </StatusBadge>
                    </div>
                    <p className="m-0 mt-0.5 text-xs text-[#4A5B70]">
                      {ticket.companies?.name || "Unknown company"} ·{" "}
                      {new Date(ticket.created_at).toLocaleDateString("en-GB", {
                        day: "numeric",
                        month: "short",
                        year: "numeric",
                      })}
                    </p>
                    <p className="m-0 mt-2 max-w-prose whitespace-pre-line break-words text-sm text-[#26384D]">
                      {ticket.description}
                    </p>
                  </div>
                  <div
                    role="group"
                    aria-label={`Actions for ${ticket.subject}`}
                    className="flex shrink-0 flex-wrap gap-2"
                  >
                    {ticket.status !== "in_progress" && (
                      <ActionButton
                        tone="secondary"
                        size="sm"
                        disabled={busy !== null}
                        busy={busy === `${ticket.id}:in_progress`}
                        busyLabel="Saving..."
                        onClick={() => void setStatus(ticket, "in_progress")}
                      >
                        <Play aria-hidden="true" />{" "}
                        {ticket.status === "resolved" ? "Reopen" : "Start"}
                      </ActionButton>
                    )}
                    {ticket.status !== "resolved" && (
                      <ActionButton
                        size="sm"
                        disabled={busy !== null}
                        busy={busy === `${ticket.id}:resolved`}
                        busyLabel="Saving..."
                        onClick={() => void setStatus(ticket, "resolved")}
                      >
                        <CheckCircle2 aria-hidden="true" /> Resolve
                      </ActionButton>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      )}
    </>
  );
}
