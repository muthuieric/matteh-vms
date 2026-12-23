"use client";

import { useCallback, useEffect, useState } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { PageHeader } from "@/components/PageHeader";
import { useCompanyProfile } from "@/hooks/useCompanyProfile";
import { authedFetch } from "@/lib/client-api";
import { useToast } from "@/components/ui/toast";
import { Loader2, MessageSquare, Send, AlertCircle } from "lucide-react";

type Ticket = {
  id: string;
  subject: string;
  description: string;
  status: "pending" | "in_progress" | "resolved";
  created_at: string;
};

function TicketStatusBadge({ status }: { status: Ticket["status"] }) {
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
}

export default function SupportPage() {
  const { toast } = useToast();
  const { user, companyId, loading: profileLoading } = useCompanyProfile();

  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [loading, setLoading] = useState(true);

  // Form State
  const [subject, setSubject] = useState("");
  const [description, setDescription] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const fetchTickets = useCallback(async () => {
    try {
      const res = await authedFetch(
        `/api/support?company_id=${companyId}`,
        {},
        { cacheTtlMs: 30000 }
      );
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Please try again.");
      setTickets(json.data);
    } catch (err) {
      toast({
        type: "error",
        title: "Unable to load support tickets",
        description: err instanceof Error ? err.message : "Please try again.",
      });
    } finally {
      setLoading(false);
    }
  }, [companyId, toast]);

  useEffect(() => {
    if (!companyId) return;
    const timer = setTimeout(() => void fetchTickets(), 0);
    return () => clearTimeout(timer);
  }, [companyId, fetchTickets]);

  const handleSubmitTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!companyId || !user || !subject.trim() || !description.trim()) return;

    setIsSubmitting(true);
    try {
      const response = await authedFetch("/api/support", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          company_id: companyId,
          created_by: user.id,
          subject,
          description,
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error);
      }

      setTickets((prev) => [result.data, ...prev]);
      setSubject("");
      setDescription("");
      toast({
        type: "success",
        title: "Ticket submitted successfully!",
        description: "Our team will review it shortly.",
      });
    } catch (err) {
      toast({
        type: "error",
        title: "Failed to submit ticket",
        description: err instanceof Error ? err.message : "Unknown error",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!companyId && !profileLoading) {
    return (
      <div className="min-h-screen bg-[#0D2842] p-6 flex items-center justify-center">
        <div className="bg-[#102A47] text-white p-8 rounded-[12px] border border-[#0A7BA7]/40 flex flex-col items-center max-w-md text-center shadow-2xl">
          <div className="w-12 h-12 rounded-lg bg-[#FFF4EB] text-[#B4500A] flex items-center justify-center mb-3">
            <AlertCircle className="w-6 h-6 text-[#F68220]" />
          </div>
          <p className="text-[11px] font-semibold tracking-[0.14em] text-[#F68220] uppercase">
            Session Notice
          </p>
          <h2 className="font-bold text-lg text-white mt-1">Profile Error</h2>
          <p className="text-sm text-[#C9D3DF] mt-1.5">
            Could not verify your account profile. Please log in again.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F5F7FA] text-[#26384D] pb-20 overflow-x-hidden">
      <PageHeader
        sectionLabel="SUPPORT"
        title="Help Desk"
        description="Submit support requests, gate setup questions, or issue reports directly to our team."
      />

      <main className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-10 mt-6 md:mt-8">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
          {/* Submit Ticket Form */}
          <div className="lg:col-span-1">
            <div className="bg-[#FFFFFF] border border-[#DCE2EA] rounded-[12px] overflow-hidden lg:sticky lg:top-6">
              <div className="h-1.5 w-full bg-[#F68220]" />
              <div className="p-6 bg-[#F8FAFC] border-b border-[#DCE2EA]">
                <p className="m-0 text-[11px] font-semibold tracking-[0.14em] text-[#0A6A90] uppercase">
                  NEW REQUEST
                </p>
                <h2 className="m-0 mt-1 text-lg font-bold text-[#0D2842]">Submit a Ticket</h2>
                <p className="m-0 mt-1 text-xs text-[#4A5B70]">
                  Need assistance with gates, billing, or accounts? Send details below.
                </p>
              </div>

              <div className="p-6">
                <form onSubmit={handleSubmitTicket} className="space-y-4">
                  <div className="space-y-1.5">
                    <Label className="text-[14px] font-medium text-[#0D2842]">
                      Subject <span className="text-[#B4500A]">*</span>
                    </Label>
                    <Input
                      required
                      placeholder="e.g. Need to add more gates"
                      value={subject}
                      onChange={(e) => setSubject(e.target.value)}
                      className="h-[46px] rounded-lg border-[#C3CCD8] text-[#0D2842] bg-[#F8FAFC] focus:bg-white"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-[14px] font-medium text-[#0D2842]">
                      Description <span className="text-[#B4500A]">*</span>
                    </Label>
                    <textarea
                      required
                      placeholder="Please describe the issue or request in detail..."
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      className="flex min-h-[124px] w-full rounded-lg border border-[#C3CCD8] bg-[#F8FAFC] px-3.5 py-2.5 text-sm text-[#0D2842] placeholder:text-[#4A5B70] focus:bg-white focus:outline-none focus:border-[#0A6A90] resize-none"
                    />
                  </div>

                  <div className="pt-2">
                    <button
                      type="submit"
                      disabled={isSubmitting || !subject.trim() || !description.trim()}
                      className="w-full h-[50px] rounded-lg bg-[#0D2842] hover:bg-[#0A7BA7] text-white text-[15px] font-semibold border-0 border-b-4 border-b-[#F68220] flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:bg-[#E8EEF4] disabled:text-[#4A5B70] disabled:border-b-0 disabled:border disabled:border-[#DCE2EA] disabled:cursor-not-allowed"
                    >
                      {isSubmitting ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin text-[#F68220]" /> Sending...
                        </>
                      ) : (
                        <>
                          <Send className="w-4 h-4 text-[#F68220]" /> Submit Ticket
                        </>
                      )}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          </div>

          {/* Ticket History List */}
          <div className="lg:col-span-2">
            <div className="bg-[#FFFFFF] border border-[#DCE2EA] rounded-[12px] overflow-hidden">
              <div className="p-6 sm:p-7 border-b border-[#DCE2EA]">
                <p className="m-0 text-[11px] font-semibold tracking-[0.14em] text-[#0A6A90] uppercase">
                  REQUEST LOG
                </p>
                <h2 className="m-0 mt-1 text-xl font-bold text-[#0D2842]">
                  Your Support History
                </h2>
                <p className="m-0 mt-1 text-xs text-[#4A5B70]">
                  Track the current status of your submitted support requests.
                </p>
              </div>

              <div className="p-0 sm:p-6 bg-[#F5F7FA]/50">
                {loading ? (
                  <div className="flex justify-center py-12">
                    <Loader2 className="w-8 h-8 animate-spin text-[#0A6A90]" />
                  </div>
                ) : tickets.length === 0 ? (
                  <div className="text-center py-16 text-[#4A5B70] bg-[#FFFFFF] sm:rounded-xl border border-dashed border-[#C3CCD8] m-0 sm:m-2 px-4">
                    <div className="bg-[#E8EEF4] w-14 h-14 rounded-xl flex items-center justify-center mx-auto mb-4 border border-[#DCE2EA]">
                      <MessageSquare className="w-7 h-7 text-[#0A6A90]" />
                    </div>
                    <p className="m-0 font-bold text-[#0D2842] text-lg">No support tickets.</p>
                    <p className="m-0 text-sm mt-1 max-w-sm mx-auto text-[#4A5B70]">
                      You haven&apos;t submitted any requests yet. Use the form on the left to reach
                      support.
                    </p>
                  </div>
                ) : (
                  <div className="rounded-none sm:rounded-[12px] border-y sm:border border-[#DCE2EA] overflow-x-auto bg-[#FFFFFF]">
                    <Table>
                      <TableHeader className="bg-[#F8FAFC]">
                        <TableRow className="border-[#DCE2EA]">
                          <TableHead className="whitespace-nowrap pl-4 sm:pl-6 font-semibold text-[#0D2842]">
                            Ticket Subject
                          </TableHead>
                          <TableHead className="whitespace-nowrap font-semibold text-[#0D2842]">
                            Status
                          </TableHead>
                          <TableHead className="whitespace-nowrap text-right pr-4 sm:pr-6 font-semibold text-[#0D2842]">
                            Date
                          </TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {tickets.map((ticket) => (
                          <TableRow
                            key={ticket.id}
                            className="border-[#DCE2EA] hover:bg-[#F5F7FA] transition-colors"
                          >
                            <TableCell className="pl-4 sm:pl-6 max-w-[260px]">
                              <p className="m-0 font-bold text-[#0D2842] truncate">
                                {ticket.subject}
                              </p>
                              <p className="m-0 text-xs text-[#4A5B70] truncate mt-0.5">
                                {ticket.description}
                              </p>
                            </TableCell>
                            <TableCell className="whitespace-nowrap">
                              <TicketStatusBadge status={ticket.status} />
                            </TableCell>
                            <TableCell className="text-right whitespace-nowrap pr-4 sm:pr-6 text-xs font-medium text-[#4A5B70]">
                              {new Date(ticket.created_at).toLocaleDateString("en-GB", {
                                day: "numeric",
                                month: "short",
                                year: "numeric",
                              })}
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
      </main>
    </div>
  );
}