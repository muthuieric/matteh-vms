"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { PageHeader } from "@/components/PageHeader";
import { useToast } from "@/components/ui/toast";
import { supabase } from "@/lib/supabase";
import { authedFetch } from "@/lib/client-api";
import { Loader2, MessageSquare, Search, Building2, RefreshCw } from "lucide-react";

type Ticket = {
  id: string;
  subject: string;
  description: string;
  status: "pending" | "in_progress" | "resolved";
  created_at: string;
  company_id: string;
  companies: { name: string } | null;
};

export default function SuperadminSupportPage() {
  const { toast } = useToast();
  const router = useRouter();
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const loadTickets = useCallback(async () => {
    const {
      data: { session },
    } = await supabase.auth.getSession();

    if (!session) {
      router.replace("/login");
      setLoading(false);
      return;
    }

    try {
      const res = await authedFetch("/api/support?all=true");
      if (res.status === 401) {
        router.replace("/login");
        return;
      }
      const json = await res.json();
      if (!res.ok) {
        const message =
          (json && typeof json === "object" && "error" in json && typeof json.error === "string"
            ? json.error
            : "Failed to load tickets.") + ` (HTTP ${res.status})`;
        throw new Error(message);
      }
      setTickets(json.data || []);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "An error occurred while loading tickets.");
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    const timer = setTimeout(() => void loadTickets(), 0);
    return () => clearTimeout(timer);
  }, [loadTickets]);

  const updateStatus = async (id: string, status: Ticket["status"]) => {
    setUpdatingId(id);

    const {
      data: { session },
    } = await supabase.auth.getSession();

    if (!session) {
      router.replace("/login");
      setUpdatingId(null);
      return;
    }

    try {
      const res = await authedFetch("/api/support", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, status }),
      });
      if (res.status === 401) {
        router.replace("/login");
        return;
      }
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        const msg =
          json && typeof json === "object" && "error" in json && typeof json.error === "string"
            ? json.error
            : "Failed to update ticket.";
        throw new Error(`${msg} (HTTP ${res.status})`);
      }
      setTickets((prev) => prev.map((t) => (t.id === id ? { ...t, status } : t)));
      toast({
        type: "success",
        title: "Ticket updated",
        description: `Status changed to ${status.replace("_", " ")}.`,
      });
    } catch (err) {
      toast({
        type: "error",
        title: "Update failed",
        description: err instanceof Error ? err.message : "Failed to update ticket.",
      });
    } finally {
      setUpdatingId(null);
    }
  };

  const filteredTickets = tickets.filter((t) => {
    const query = searchTerm.toLowerCase();
    const matchesSearch =
      t.subject.toLowerCase().includes(query) ||
      t.description.toLowerCase().includes(query) ||
      (t.companies?.name || "").toLowerCase().includes(query);
    const matchesStatus = statusFilter === "all" || t.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  const statusBadge = (status: Ticket["status"]) => {
    if (status === "pending") {
      return (
        <span className="inline-flex items-center gap-2 rounded-full bg-[#FFF7ED] px-2.5 py-1 text-xs font-semibold text-[#9A3412] border border-[#FED7AA]">
          <span className="h-1.5 w-1.5 rounded-full bg-[#F68220] shrink-0" />
          Pending
        </span>
      );
    }
    if (status === "in_progress") {
      return (
        <span className="inline-flex items-center gap-2 rounded-full bg-[#EFF6FF] px-2.5 py-1 text-xs font-semibold text-[#0A6A90] border border-[#BFDBFE]">
          <span className="h-1.5 w-1.5 rounded-full bg-[#0A6A90] shrink-0" />
          In Progress
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-2 rounded-full bg-[#F0FDF4] px-2.5 py-1 text-xs font-semibold text-[#166534] border border-[#BBF7D0]">
        <span className="h-1.5 w-1.5 rounded-full bg-[#16A34A] shrink-0" />
        Resolved
      </span>
    );
  };

  return (
    <div className="min-h-screen bg-[#F5F7FA] text-[#26384D] pb-12">
      <PageHeader
        sectionLabel="PLATFORM CONTROL"
        title="Support Desk"
        description="Review and manage support tickets submitted across all companies."
        actions={
          <button
            type="button"
            onClick={() => void loadTickets()}
            className="inline-flex h-[42px] items-center justify-center rounded-lg bg-[#102A47] hover:bg-[#0A7BA7] px-4 text-sm font-semibold text-white border border-white/20 border-b-4 border-b-[#F68220] transition-colors cursor-pointer shrink-0"
          >
            <RefreshCw className="w-4 h-4 mr-2 text-[#F68220]" /> Refresh
          </button>
        }
      />

      <div className="mx-auto max-w-6xl px-4 md:px-6 lg:px-10 mt-6 md:mt-8 space-y-6 md:space-y-8">
        {error && (
          <div className="bg-[#FFF4EB] text-[#B4500A] p-4 rounded-[12px] border border-[#F68220]/40 text-sm font-medium">
            {error}
          </div>
        )}

        <div className="rounded-[12px] border border-[#DCE2EA] bg-[#FFFFFF] overflow-hidden">
          <div className="p-6 space-y-4 border-b border-[#DCE2EA]">
            <div>
              <p className="m-0 text-[11px] font-semibold tracking-[0.12em] text-[#0A6A90] uppercase">
                TICKET QUEUE
              </p>
              <h2 className="m-0 mt-1 text-lg font-bold text-[#0D2842]">All Support Tickets</h2>
              <p className="m-0 mt-1 text-sm text-[#4A5B70]">
                Live list of every support request submitted by companies.
              </p>
            </div>

            <div className="flex flex-col md:flex-row gap-3.5">
              <div className="relative flex-1">
                <Search className="absolute left-3.5 top-3.5 h-4 w-4 text-[#4A5B70]" />
                <Input
                  placeholder="Search subject, description or company..."
                  className="pl-10 h-[44px] rounded-lg border-[#C3CCD8] bg-[#F8FAFC] text-[#0D2842] focus:bg-white w-full"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                />
              </div>
              <select
                className="h-[44px] rounded-lg border border-[#C3CCD8] bg-[#F8FAFC] px-3.5 text-sm font-medium text-[#0D2842] focus:outline-none focus:border-[#0A6A90] focus:bg-white"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
              >
                <option value="all">All Statuses</option>
                <option value="pending">Pending</option>
                <option value="in_progress">In Progress</option>
                <option value="resolved">Resolved</option>
              </select>
            </div>
          </div>

          <div>
            {loading ? (
              <div className="text-center py-14 text-[#4A5B70]">
                <Loader2 className="w-8 h-8 animate-spin mx-auto mb-3 text-[#0A6A90]" />
                <p className="m-0 text-sm font-medium">Loading tickets...</p>
              </div>
            ) : tickets.length === 0 ? (
              <div className="text-center py-16 text-[#4A5B70] px-4">
                <div className="bg-[#F8FAFC] border border-[#DCE2EA] w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4">
                  <MessageSquare className="w-8 h-8 text-[#0A6A90]" />
                </div>
                <p className="m-0 font-bold text-[#0D2842] text-lg">No support tickets</p>
                <p className="m-0 text-sm mt-1 max-w-sm mx-auto">
                  No companies have submitted support requests yet.
                </p>
              </div>
            ) : filteredTickets.length === 0 ? (
              <div className="text-center py-14 text-[#4A5B70] px-4">
                <p className="m-0 font-bold text-[#0D2842]">No matching results</p>
                <p className="m-0 text-sm mt-1">Try adjusting your search or filters.</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader className="bg-[#F8FAFC] border-b border-[#DCE2EA]">
                    <TableRow>
                      <TableHead className="pl-6 py-3.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#4A5B70] whitespace-nowrap">
                        Company
                      </TableHead>
                      <TableHead className="py-3.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#4A5B70] whitespace-nowrap">
                        Subject
                      </TableHead>
                      <TableHead className="py-3.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#4A5B70] whitespace-nowrap">
                        Status
                      </TableHead>
                      <TableHead className="py-3.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#4A5B70] whitespace-nowrap">
                        Date
                      </TableHead>
                      <TableHead className="pr-6 py-3.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#4A5B70] whitespace-nowrap text-right">
                        Actions
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody className="divide-y divide-[#DCE2EA]">
                    {filteredTickets.map((ticket) => (
                      <TableRow
                        key={ticket.id}
                        className="hover:bg-[#F8FAFC] transition-colors align-top"
                      >
                        <TableCell className="pl-6 py-4 font-semibold text-[#0D2842] whitespace-nowrap">
                          <div className="flex items-center gap-2">
                            <Building2 className="w-4 h-4 text-[#0A6A90] shrink-0" />
                            <span className="truncate max-w-[180px] block">
                              {ticket.companies?.name || "Unknown"}
                            </span>
                          </div>
                        </TableCell>
                        <TableCell className="py-4 max-w-[280px]">
                          <p className="m-0 font-bold text-[#0D2842] truncate">{ticket.subject}</p>
                          <p className="m-0 text-xs text-[#4A5B70] truncate mt-0.5">
                            {ticket.description}
                          </p>
                        </TableCell>
                        <TableCell className="py-4 whitespace-nowrap">
                          {statusBadge(ticket.status)}
                        </TableCell>
                        <TableCell className="py-4 text-sm text-[#4A5B70] whitespace-nowrap">
                          {new Date(ticket.created_at).toLocaleDateString("en-GB", {
                            day: "numeric",
                            month: "short",
                            year: "numeric",
                          })}
                        </TableCell>
                        <TableCell className="pr-6 py-4 whitespace-nowrap text-right">
                          <div className="flex items-center justify-end gap-2">
                            {ticket.status !== "in_progress" && (
                              <button
                                type="button"
                                disabled={updatingId === ticket.id}
                                onClick={() => void updateStatus(ticket.id, "in_progress")}
                                className="inline-flex h-8 items-center rounded-lg bg-[#FFFFFF] hover:bg-[#E8EEF4] border border-[#C3CCD8] px-3 text-xs font-semibold text-[#0D2842] transition-colors cursor-pointer disabled:opacity-50"
                              >
                                Start
                              </button>
                            )}
                            {ticket.status !== "resolved" && (
                              <button
                                type="button"
                                disabled={updatingId === ticket.id}
                                onClick={() => void updateStatus(ticket.id, "resolved")}
                                className="inline-flex h-8 items-center rounded-lg bg-[#0D2842] hover:bg-[#0A7BA7] px-3 text-xs font-semibold text-white border-0 border-b-4 border-b-[#F68220] transition-colors cursor-pointer disabled:opacity-50 shrink-0"
                              >
                                Resolve
                              </button>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}