"use client";

import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { authedFetch } from "@/lib/client-api";
import { useToast } from "@/components/ui/toast";
import { ConfirmDialog } from "@/components/ui/dialogs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { AlertOctagon, Flag, Loader2, Plus, X, ShieldAlert, Search } from "lucide-react";
import PhoneInput from "react-phone-input-2";
import "react-phone-input-2/lib/style.css";

type RedFlag = {
  id: string;
  name: string;
  id_number: string | null;
  phone: string | null;
  reason: string | null | undefined;
};

export default function BlacklistPage() {
  const { toast } = useToast();
  const [companyId, setCompanyId] = useState<string | null>(null);
  const [redFlags, setRedFlags] = useState<RedFlag[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [pendingDelete, setPendingDelete] = useState<{ id: string; name: string } | null>(null);

  // Red Flag Form State
  const [showRedFlagModal, setShowRedFlagModal] = useState(false);
  const [isSubmittingRedFlag, setIsSubmittingRedFlag] = useState(false);
  const [newRedFlag, setNewRedFlag] = useState({ name: "", id_number: "", phone: "", reason: "" });

  const fetchData = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const { data: authData } = await supabase.auth.getUser();

      if (authData?.user) {
        const { data: profileData } = await supabase
          .from("profiles")
          .select("company_id")
          .eq("id", authData.user.id)
          .single();

        if (profileData?.company_id) {
          setCompanyId(profileData.company_id);

          const res = await authedFetch(`/api/red-flags?company_id=${profileData.company_id}`);
          const json = await res.json().catch(() => ({}));
          if (!res.ok) {
            throw new Error(json.error || "Could not load restricted visitors.");
          }
          if (json.data) setRedFlags(json.data);
        }
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : "Error fetching red flags.";
      setErrorMsg(message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchData();
  }, [fetchData]);

  const handleCreateRedFlag = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!companyId) return;

    setIsSubmittingRedFlag(true);
    try {
      let finalPhone = newRedFlag.phone;
      if (finalPhone && !finalPhone.startsWith("+")) {
        finalPhone = `+${finalPhone}`;
      }

      const response = await authedFetch("/api/red-flags", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          company_id: companyId,
          name: newRedFlag.name,
          id_number: newRedFlag.id_number,
          phone: finalPhone,
          reason: newRedFlag.reason,
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error);
      }

      setNewRedFlag({ name: "", id_number: "", phone: "", reason: "" });
      setShowRedFlagModal(false);
      toast({
        type: "success",
        title: "Red flag added",
        description: `${newRedFlag.name} has been added to the restriction list.`,
      });
      await fetchData();
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to add red flag.";
      toast({ type: "error", title: "Save failed", description: message });
    } finally {
      setIsSubmittingRedFlag(false);
    }
  };

  const handleDeleteRedFlag = (id: string, name: string) => {
    setPendingDelete({ id, name });
  };

  const confirmDeleteRedFlag = async () => {
    const target = pendingDelete;
    if (!target) return;
    setPendingDelete(null);

    try {
      const response = await authedFetch(`/api/red-flags?id=${target.id}`, {
        method: "DELETE",
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error);
      }

      setRedFlags((prev) => prev.filter((r) => r.id !== target.id));
      toast({
        type: "success",
        title: "Restriction removed",
        description: `${target.name} has been removed from the restriction list.`,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to remove red flag.";
      toast({ type: "error", title: "Remove failed", description: message });
    }
  };

  const filteredRedFlags = redFlags.filter((flag) => {
    const q = searchQuery.toLowerCase().trim();
    if (!q) return true;
    return (
      flag.name?.toLowerCase().includes(q) ||
      flag.id_number?.toLowerCase().includes(q) ||
      flag.phone?.toLowerCase().includes(q) ||
      flag.reason?.toLowerCase().includes(q)
    );
  });

  if (!companyId && !loading) {
    return (
      <div className="min-h-screen bg-[#0D2842] p-6 flex items-center justify-center">
        <div className="bg-[#102A47] text-white p-8 rounded-[12px] border border-[#0A7BA7]/40 text-center max-w-md shadow-2xl">
          <div className="w-12 h-12 rounded-lg bg-[#FFF4EB] text-[#B4500A] flex items-center justify-center mx-auto mb-4">
            <AlertOctagon className="w-6 h-6 text-[#F68220]" />
          </div>
          <p className="text-[11px] font-semibold tracking-[0.14em] text-[#F68220] uppercase">
            Session Notice
          </p>
          <h2 className="font-bold text-lg text-white mt-1">Profile Error</h2>
          <p className="text-sm text-[#C9D3DF] mt-1.5">
            Could not verify your building manager profile. Please log in again.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F5F7FA] text-[#26384D] pb-20 overflow-x-hidden">
      {/* Top Navy Header Band matching RegisterPage, GuardDashboard & BillingPage */}
      <header className="relative bg-[#0D2842] text-white border-b border-white/10 overflow-hidden">
        <div
          className="pointer-events-none absolute right-0 bottom-0 w-0 h-0 border-solid border-transparent border-[#0A7BA7]/40"
          style={{ borderWidth: "0 0 120px 120px" }}
          aria-hidden="true"
        />

        <div className="relative z-10 max-w-6xl mx-auto px-6 sm:px-8 py-8">
          <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-5">
            <div className="flex flex-col gap-2.5">
              <div className="flex items-center gap-3">
                <span className="px-2.5 py-1 rounded border border-white/25 bg-white/10 text-[11px] font-semibold tracking-[0.14em] text-[#F68220] uppercase">
                  MATTEH VMS
                </span>
                <span className="w-8 h-[3px] bg-[#F68220]" />
                <span className="text-xs tracking-[0.14em] text-[#B8C4D2] uppercase">
                  Gate Security Controls
                </span>
              </div>
              <h1 className="m-0 text-2xl sm:text-3xl font-bold tracking-[-0.01em] text-white">
                Restricted Access
              </h1>
              <p className="m-0 text-sm text-[#C9D3DF]">
                Manage red-flagged individuals restricted from checking in across your gates.
              </p>
            </div>

            <div className="flex items-center gap-3 self-start sm:self-auto">
              <div className="hidden md:flex items-center gap-2 rounded-lg bg-[#102A47] border border-[#0A7BA7]/35 px-3.5 py-2.5 text-xs font-semibold text-[#C9D3DF]">
                <ShieldAlert className="w-4 h-4 text-[#F68220]" />
                <span>{redFlags.length} Active Flags</span>
              </div>

              <button
                type="button"
                onClick={() => setShowRedFlagModal(true)}
                className="inline-flex items-center justify-center h-11 px-5 rounded-lg bg-[#0D2842] hover:bg-[#0A7BA7] text-white text-sm font-semibold border border-white/20 border-b-4 border-b-[#F68220] transition-colors cursor-pointer"
              >
                <Plus className="mr-2 h-4 w-4 text-[#F68220]" /> Add Red Flag
              </button>
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-6 sm:px-8 py-8 space-y-6">
        {errorMsg && (
          <div
            role="alert"
            className="rounded-[12px] border border-[#F68220]/40 bg-[#FFF4EB] px-5 py-4 text-sm font-medium text-[#B4500A]"
          >
            {errorMsg}
          </div>
        )}
        {/* RED FLAGS / BLACKLIST TABLE CARD */}
        <div className="bg-[#FFFFFF] border border-[#DCE2EA] rounded-[12px] overflow-hidden">
          <div className="p-6 sm:p-7 border-b border-[#DCE2EA] flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <p className="m-0 text-[11px] font-semibold tracking-[0.14em] text-[#0A6A90] uppercase">
                WATCHLIST DIRECTORY
              </p>
              <h2 className="m-0 mt-1 text-xl font-bold text-[#0D2842]">
                Restricted Visitors
              </h2>
              <p className="m-0 mt-1 text-sm text-[#4A5B70]">
                Visitors matching these records are flagged and blocked from gate check-in.
              </p>
            </div>

            {redFlags.length > 0 && (
              <div className="relative w-full md:w-64">
                <Search className="absolute left-3 top-3 h-4 w-4 text-[#4A5B70]" />
                <Input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search name, ID, phone..."
                  className="h-[42px] pl-9 rounded-lg border-[#C3CCD8] text-[#0D2842] bg-[#F8FAFC] focus:bg-white"
                />
              </div>
            )}
          </div>

          <div className="p-6 sm:p-7 bg-[#F5F7FA]/50">
            {loading ? (
              <div className="flex justify-center py-12">
                <Loader2 className="w-8 h-8 animate-spin text-[#0A6A90]" />
              </div>
            ) : redFlags.length === 0 ? (
              <div className="text-center py-16 text-[#4A5B70] bg-[#FFFFFF] rounded-[12px] border border-dashed border-[#C3CCD8] px-4">
                <div className="bg-[#E8EEF4] w-14 h-14 rounded-xl flex items-center justify-center mx-auto mb-4 border border-[#DCE2EA]">
                  <Flag className="w-7 h-7 text-[#0A6A90]" />
                </div>
                <p className="m-0 font-bold text-[#0D2842] text-lg">No visitors restricted.</p>
                <p className="m-0 text-sm mt-1 max-w-sm mx-auto text-[#4A5B70]">
                  Your building currently has no red-flagged individuals on the restriction list.
                </p>
              </div>
            ) : filteredRedFlags.length === 0 ? (
              <div className="text-center py-12 bg-[#FFFFFF] rounded-[12px] border border-[#DCE2EA] px-4">
                <p className="m-0 text-sm text-[#4A5B70]">
                  No restricted visitors match &ldquo;{searchQuery}&rdquo;.
                </p>
              </div>
            ) : (
              <div className="rounded-[12px] border border-[#DCE2EA] overflow-x-auto bg-[#FFFFFF]">
                <Table>
                  <TableHeader className="bg-[#F8FAFC]">
                    <TableRow className="border-[#DCE2EA]">
                      <TableHead className="whitespace-nowrap pl-5 font-semibold text-[#0D2842]">
                        Name
                      </TableHead>
                      <TableHead className="whitespace-nowrap font-semibold text-[#0D2842]">
                        ID Number
                      </TableHead>
                      <TableHead className="whitespace-nowrap font-semibold text-[#0D2842]">
                        Phone Number
                      </TableHead>
                      <TableHead className="whitespace-nowrap font-semibold text-[#0D2842]">
                        Reason for Restriction
                      </TableHead>
                      <TableHead className="whitespace-nowrap text-right pr-5 font-semibold text-[#0D2842]">
                        Actions
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredRedFlags.map((flag) => (
                      <TableRow
                        key={flag.id}
                        className="border-[#DCE2EA] hover:bg-[#FFF4EB]/45 transition-colors"
                      >
                        <TableCell className="font-bold text-[#0D2842] whitespace-nowrap pl-5">
                          <div className="flex items-center gap-2.5">
                            <span className="w-2 h-2 rounded-full bg-[#F68220] shrink-0" />
                            <span>{flag.name}</span>
                          </div>
                        </TableCell>
                        <TableCell className="font-mono text-xs text-[#0D2842] whitespace-nowrap">
                          <span className="px-2.5 py-1 rounded bg-[#F5F7FA] border border-[#DCE2EA]">
                            {flag.id_number}
                          </span>
                        </TableCell>
                        <TableCell className="font-mono text-xs text-[#4A5B70] whitespace-nowrap">
                          {flag.phone}
                        </TableCell>
                        <TableCell className="max-w-[300px] truncate" title={String(flag.reason ?? "")}>
                          <span className="inline-flex items-center px-2.5 py-1 rounded-md text-xs font-medium bg-[#FFF4EB] text-[#B4500A] border border-[#F68220]/30">
                            {flag.reason}
                          </span>
                        </TableCell>
                        <TableCell className="text-right whitespace-nowrap pr-5">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handleDeleteRedFlag(flag.id, flag.name)}
                            className="h-8 px-3 rounded-lg text-[#0D2842] border-[#C3CCD8] bg-[#FFFFFF] hover:bg-[#E8EEF4] transition-colors"
                            title="Remove from Restriction List"
                          >
                            <X className="h-4 w-4 sm:mr-1 text-[#0A6A90]" />
                            <span className="hidden sm:inline font-semibold">Pardon</span>
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </div>
        </div>
      </main>

      {/* --- ADD RED FLAG MODAL --- */}
      {showRedFlagModal && (
        <div
          className="fixed inset-0 bg-[#0D2842]/75 z-50 flex items-center justify-center p-4 backdrop-blur-xs"
          onClick={() => setShowRedFlagModal(false)}
        >
          <div
            className="w-full max-w-md shadow-2xl relative border border-[#DCE2EA] rounded-[12px] overflow-hidden bg-[#FFFFFF]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="h-1.5 w-full bg-[#F68220]" />

            <button
              type="button"
              onClick={() => setShowRedFlagModal(false)}
              className="absolute top-5 right-4 text-[#4A5B70] hover:text-[#0D2842] bg-[#F5F7FA] hover:bg-[#E8EEF4] rounded-lg p-1.5 transition-colors cursor-pointer"
            >
              <X size={18} />
            </button>

            <div className="pt-7 px-7 pb-4 border-b border-[#DCE2EA]">
              <p className="m-0 text-[11px] font-semibold tracking-[0.14em] text-[#B4500A] uppercase">
                SECURITY RESTRICTION
              </p>
              <h2 className="m-0 mt-1 text-xl font-bold text-[#0D2842] flex items-center gap-2">
                <AlertOctagon className="h-5 w-5 text-[#F68220]" /> Add Red Flag
              </h2>
              <p className="m-0 mt-1 text-sm text-[#4A5B70]">
                Prevent a specific individual from registering at any gate.
              </p>
            </div>

            <div className="p-7">
              <form onSubmit={handleCreateRedFlag} className="space-y-4">
                <div className="space-y-1.5">
                  <Label className="text-[14px] font-medium text-[#0D2842]">
                    Visitor Name <span className="text-[#B4500A]">*</span>
                  </Label>
                  <Input
                    required
                    placeholder="e.g. John Doe"
                    value={newRedFlag.name}
                    onChange={(e) => setNewRedFlag({ ...newRedFlag, name: e.target.value })}
                    className="h-[46px] rounded-lg border-[#C3CCD8] text-[#0D2842] bg-[#F8FAFC] focus:bg-white"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <Label className="text-[14px] font-medium text-[#0D2842]">
                      ID Number <span className="text-[#B4500A]">*</span>
                    </Label>
                    <Input
                      required
                      placeholder="e.g. 12345678"
                      value={newRedFlag.id_number}
                      onChange={(e) => setNewRedFlag({ ...newRedFlag, id_number: e.target.value })}
                      className="h-[46px] rounded-lg border-[#C3CCD8] text-[#0D2842] bg-[#F8FAFC] focus:bg-white"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-[14px] font-medium text-[#0D2842]">
                      Phone Number <span className="text-[#B4500A]">*</span>
                    </Label>
                    <PhoneInput
                      country="ke"
                      value={newRedFlag.phone}
                      onChange={(phone) => setNewRedFlag({ ...newRedFlag, phone })}
                      inputClass="!w-full !h-[46px] !text-[#0D2842] !bg-[#F8FAFC] !rounded-lg !border !border-[#C3CCD8] focus:!bg-white px-3"
                      containerClass="w-full"
                      buttonClass="!border-[#C3CCD8] !bg-[#F1F4F8] !rounded-l-lg hover:!bg-[#E8EEF4]"
                    />
                  </div>
                </div>

                <p className="m-0 text-xs text-[#4A5B70] leading-relaxed">
                  Future check-ins will trigger an alert if the visitor matches any of these details.
                </p>

                <div className="space-y-1.5">
                  <Label className="text-[14px] font-medium text-[#0D2842]">
                    Reason for Restriction <span className="text-[#B4500A]">*</span>
                  </Label>
                  <Input
                    required
                    placeholder="e.g. Hostile behavior, restricted by management"
                    value={newRedFlag.reason}
                    onChange={(e) => setNewRedFlag({ ...newRedFlag, reason: e.target.value })}
                    className="h-[46px] rounded-lg border-[#C3CCD8] text-[#0D2842] bg-[#F8FAFC] focus:bg-white"
                  />
                </div>

                <div className="pt-3">
                  <button
                    type="submit"
                    disabled={isSubmittingRedFlag}
                    className="w-full h-[50px] rounded-lg bg-[#0D2842] hover:bg-[#0A7BA7] text-white text-[15px] font-semibold border-b-4 border-b-[#F68220] flex items-center justify-center transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {isSubmittingRedFlag ? (
                      <>
                        <Loader2 className="w-5 h-5 mr-2 animate-spin text-[#F68220]" /> Saving...
                      </>
                    ) : (
                      "Add Red Flag"
                    )}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        isOpen={Boolean(pendingDelete)}
        title="Remove Red Flag"
        description={`Are you sure you want to remove the red flag for ${pendingDelete?.name ?? "this visitor"}? They will be allowed to enter the building again.`}
        confirmLabel="Remove"
        cancelLabel="Cancel"
        onConfirm={() => void confirmDeleteRedFlag()}
        onClose={() => setPendingDelete(null)}
      />
    </div>
  );
}