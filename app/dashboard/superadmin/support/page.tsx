"use client";

import { useEffect, useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { LifeBuoy, Loader2, MessageSquare, Clock, CheckCircle2, Search, Building2, RefreshCw } from "lucide-react";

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
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  useEffect(() => {
    fetchTickets();
  }, []);

  const fetchTickets = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/support?all=true");
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load tickets.");
      setTickets(json.data || []);
    } catch (err: any) {
      setError(err.message || "An error occurred while loading tickets.");
    } finally {
      setLoading(false);
    }
  };

  const updateStatus = async (id: string, status: string) => {
    setUpdatingId(id);
    try {
      const res = await fetch("/api/support", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, status }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to update ticket.");
      setTickets((prev) => prev.map((t) => (t.id === id ? { ...t, status: status as Ticket["status"] } : t)));
    } catch (err: any) {
      alert(err.message || "Failed to update ticket.");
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

  const statusBadge = (status: string) => {
    if (status === "pending")
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2 py-1 text-xs font-semibold text-amber-700 border border-amber-200">
          <Clock className="w-3.5 h-3.5" /> Pending Review
        </span>
      );
    if (status === "in_progress")
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-2 py-1 text-xs font-semibold text-blue-700 border border-blue-200">
          <Loader2 className="w-3.5 h-3.5 animate-spin" /> In Progress
        </span>
      );
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-green-50 px-2 py-1 text-xs font-semibold text-green-700 border border-green-200">
        <CheckCircle2 className="w-3.5 h-3.5" /> Resolved
      </span>
    );
  };

  return (
    <div className="p-4 md:p-6 lg:p-10 max-w-6xl mx-auto space-y-6 md:space-y-8">
      {/* Header */}
      <div className="border-b border-zinc-200 pb-4 flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-3">
          <div className="p-3 bg-blue-100 text-blue-700 rounded-lg shrink-0">
            <LifeBuoy className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-2xl md:text-3xl font-bold text-zinc-900">Support Desk</h1>
            <p className="text-zinc-500 mt-1 text-sm md:text-base">Review and manage support tickets across all companies.</p>
          </div>
        </div>
        <Button variant="outline" onClick={fetchTickets} className="shrink-0">
          <RefreshCw className="w-4 h-4 mr-2" /> Refresh
        </Button>
      </div>

      {error && (
        <div className="bg-red-50 text-red-700 p-4 rounded-xl border border-red-200 text-sm font-medium">{error}</div>
      )}

      <Card className="shadow-sm border-zinc-200 bg-white/90 backdrop-blur-sm overflow-hidden">
        <CardHeader className="pb-4 space-y-4 border-b border-zinc-200/60 mb-2">
          <div>
            <CardTitle>All Support Tickets</CardTitle>
            <CardDescription>Real-time list of every ticket submitted by companies.</CardDescription>
          </div>
          <div className="flex flex-col md:flex-row gap-4">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-zinc-400" />
              <Input
                placeholder="Search subject, description or company..."
                className="pl-9 bg-white/80 border-zinc-200 w-full"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>
            <select
              className="h-10 rounded-md border border-zinc-200 bg-white/80 px-3 text-sm text-zinc-700"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="all">All Statuses</option>
              <option value="pending">Pending Review</option>
              <option value="in_progress">In Progress</option>
              <option value="resolved">Resolved</option>
            </select>
          </div>
        </CardHeader>

        <CardContent className="p-0">
          {loading ? (
            <div className="text-center py-12 text-zinc-500">
              <Loader2 className="w-8 h-8 animate-spin mx-auto mb-3 text-blue-600" />
              Loading tickets...
            </div>
          ) : tickets.length === 0 ? (
            <div className="text-center py-16 text-zinc-500 px-4">
              <div className="bg-white border border-zinc-200 shadow-sm w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4">
                <MessageSquare className="w-8 h-8 text-zinc-400" />
              </div>
              <p className="font-bold text-zinc-900 text-lg">No support tickets</p>
              <p className="text-sm mt-1 max-w-sm mx-auto">No companies have submitted support requests yet.</p>
            </div>
          ) : filteredTickets.length === 0 ? (
            <div className="text-center py-12 text-zinc-500 px-4">
              <p className="font-bold text-zinc-900">No matching results</p>
              <p className="text-sm mt-1">Try adjusting your search or filters.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader className="bg-zinc-50/80">
                  <TableRow>
                    <TableHead className="pl-6 py-4 text-zinc-600 whitespace-nowrap">Company</TableHead>
                    <TableHead className="text-zinc-600 whitespace-nowrap">Subject</TableHead>
                    <TableHead className="text-zinc-600 whitespace-nowrap">Status</TableHead>
                    <TableHead className="text-zinc-600 whitespace-nowrap">Date</TableHead>
                    <TableHead className="pr-6 text-zinc-600 whitespace-nowrap text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredTickets.map((ticket) => (
                    <TableRow key={ticket.id} className="hover:bg-zinc-50/80 transition-colors align-top">
                      <TableCell className="pl-6 font-semibold text-zinc-900 whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          <Building2 className="w-4 h-4 text-zinc-400 shrink-0" />
                          <span className="truncate max-w-[180px] block">{ticket.companies?.name || "Unknown"}</span>
                        </div>
                      </TableCell>
                      <TableCell className="max-w-[280px]">
                        <p className="font-bold text-zinc-900 truncate">{ticket.subject}</p>
                        <p className="text-xs text-zinc-500 truncate mt-0.5">{ticket.description}</p>
                      </TableCell>
                      <TableCell className="whitespace-nowrap">{statusBadge(ticket.status)}</TableCell>
                      <TableCell className="text-sm text-zinc-500 whitespace-nowrap">
                        {new Date(ticket.created_at).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}
                      </TableCell>
                      <TableCell className="pr-6 whitespace-nowrap text-right">
                        <div className="flex items-center justify-end gap-2">
                          {ticket.status !== "in_progress" && (
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={updatingId === ticket.id}
                              onClick={() => updateStatus(ticket.id, "in_progress")}
                            >
                              Start
                            </Button>
                          )}
                          {ticket.status !== "resolved" && (
                            <Button
                              size="sm"
                              className="bg-green-600 hover:bg-green-700 text-white"
                              disabled={updatingId === ticket.id}
                              onClick={() => updateStatus(ticket.id, "resolved")}
                            >
                              Resolve
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}