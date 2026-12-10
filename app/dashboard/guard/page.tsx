"use client";

import { useEffect, useState, useRef, useCallback } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { PageHeader } from "@/components/PageHeader";
import { useCompanyProfile } from "@/hooks/useCompanyProfile";
import { ConfirmDialog } from "@/components/ui/dialogs";
import { useToast } from "@/components/ui/toast";

import AddVisitorModal from "@/components/AddVisitorModal";

import {
  X,
  UserCircle,
  LogOut,
  Search,
  Clock,
  CheckCircle2,
  UserPlus,
  Info,
  DoorOpen,
  QrCode,
  Printer,
  ShieldCheck,
  Keyboard,
} from "lucide-react";

type Visitor = {
  id: string;
  name: string;
  phone: string;
  status: "pending" | "checked_in" | "checked_out" | "auto_checked_out";
  created_at: string;
  checked_in_at?: string;
  document_type: string;
  id_number?: string;
  otp_code?: string;
  company_id: string;
  photo_url?: string;
  host_name?: string;
  host_confirmed?: boolean;
  purpose?: string;
  vehicle_reg?: string;
  custom_data?: Record<string, string>;
  gate_id?: string | null;
};

export default function GuardDashboard() {
  const router = useRouter();
  const { toast } = useToast();
  const { companyId, company, isLocked, loading: profileLoading } = useCompanyProfile();

  const [visitors, setVisitors] = useState<Visitor[]>([]);
  const [loading, setLoading] = useState(true);

  const [guardGateId, setGuardGateId] = useState<string | null>(null);
  const [guardGateName, setGuardGateName] = useState<string>("All Gates");

  const [customFieldLabels, setCustomFieldLabels] = useState<Record<string, string>>({});
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "pending" | "checked_in">("all");

  const [requirePhoto, setRequirePhoto] = useState<boolean>(false);
  const [askPhone, setAskPhone] = useState<boolean>(true);
  const [askId, setAskId] = useState<boolean>(true);
  const [askHost, setAskHost] = useState<boolean>(false);
  const [askPurpose, setAskPurpose] = useState<boolean>(false);
  const [askVehicle, setAskVehicle] = useState<boolean>(false);

  const [verifyingId, setVerifyingId] = useState<string | null>(null);
  const [sendingOtpId, setSendingOtpId] = useState<string | null>(null);
  const [otpInput, setOtpInput] = useState("");

  const [showAddModal, setShowAddModal] = useState(false);
  const [showQrModal, setShowQrModal] = useState(false);
  const [enlargedPhoto, setEnlargedPhoto] = useState<string | null>(null);
  const [infoModalVisitor, setInfoModalVisitor] = useState<Visitor | null>(null);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [showConfirmDialog, setShowConfirmDialog] = useState(false);
  const [confirmAction, setConfirmAction] = useState<(() => void) | null>(null);
  const [confirmTitle, setConfirmTitle] = useState("");
  const [confirmDescription, setConfirmDescription] = useState("");

  const searchInputRef = useRef<HTMLInputElement>(null);
  const isLockedRef = useRef(isLocked);

  useEffect(() => {
    isLockedRef.current = isLocked;
  }, [isLocked]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        if (e.key === "Escape") {
          if (showAddModal) setShowAddModal(false);
          if (showQrModal) setShowQrModal(false);
          if (enlargedPhoto) setEnlargedPhoto(null);
          if (infoModalVisitor) setInfoModalVisitor(null);
          if (showShortcuts) setShowShortcuts(false);
        }
        return;
      }

      switch (e.key.toLowerCase()) {
        case "f":
          e.preventDefault();
          searchInputRef.current?.focus();
          break;
        case "n":
          e.preventDefault();
          if (!isLocked) setShowAddModal(true);
          break;
        case "q":
          e.preventDefault();
          setShowQrModal(true);
          break;
        case "r":
          e.preventDefault();
          window.location.reload();
          break;
        case "1":
          e.preventDefault();
          setStatusFilter("all");
          break;
        case "2":
          e.preventDefault();
          setStatusFilter("pending");
          break;
        case "3":
          e.preventDefault();
          setStatusFilter("checked_in");
          break;
        case "?":
          e.preventDefault();
          setShowShortcuts(true);
          break;
        case "escape":
          if (showAddModal) setShowAddModal(false);
          if (showQrModal) setShowQrModal(false);
          if (enlargedPhoto) setEnlargedPhoto(null);
          if (infoModalVisitor) setInfoModalVisitor(null);
          if (showShortcuts) setShowShortcuts(false);
          break;
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [showAddModal, showQrModal, enlargedPhoto, infoModalVisitor, showShortcuts, isLocked]);

  useEffect(() => {
    if (!companyId) {
      setLoading(false);
      return;
    }

    const initializeDashboard = async () => {
      // Resolve the guard's own profile to find their assigned gate_id.
      const { data: authData, error: authError } = await supabase.auth.getUser();
      if (authError || !authData.user) {
        setLoading(false);
        return;
      }

      const { data: profileData } = await supabase
        .from("profiles")
        .select("gate_id")
        .eq("id", authData.user.id)
        .single();

      const currentGateId = profileData?.gate_id ?? null;
      setGuardGateId(currentGateId);

      if (currentGateId) {
        const { data: gateData } = await supabase
          .from("gates")
          .select("name")
          .eq("id", currentGateId)
          .single();

        if (gateData) setGuardGateName(gateData.name);
      }

      // Load company settings scoped by companyId.
      const { data: companyData } = await supabase
        .from("companies")
        .select(
          "require_photo, ask_phone, ask_id, ask_host, ask_purpose, ask_vehicle, custom_fields, is_locked, subscription_ends_at"
        )
        .eq("id", companyId)
        .maybeSingle();

      if (companyData) {
        setRequirePhoto(companyData.require_photo || false);
        setAskPhone(companyData.ask_phone !== false);
        setAskId(companyData.ask_id !== false);
        setAskHost(companyData.ask_host || false);
        setAskPurpose(companyData.ask_purpose || false);
        setAskVehicle(companyData.ask_vehicle || false);

        if (companyData.custom_fields) {
          const labelMap: Record<string, string> = {};
          companyData.custom_fields.forEach((f: { id: string; label: string }) => {
            labelMap[f.id] = f.label;
          });
          setCustomFieldLabels(labelMap);
        }
      }

      const startOfToday = new Date();
      startOfToday.setHours(0, 0, 0, 0);

      try {
        await supabase
          .from("visitors")
          .update({
            status: "auto_checked_out",
            checked_out_at: new Date().toISOString(),
            otp_code: null,
          })
          .eq("company_id", companyId)
          .in("status", ["pending", "checked_in"])
          .lt("created_at", startOfToday.toISOString());
      } catch (err) {
        console.error("Auto-checkout script failed:", err);
      }

      let query = supabase
        .from("visitors")
        .select("*")
        .eq("company_id", companyId)
        .gte("created_at", startOfToday.toISOString())
        .in("status", ["pending", "checked_in"])
        .order("created_at", { ascending: false });

      if (currentGateId) {
        query = query.eq("gate_id", currentGateId);
      }

      const { data: visitorData, error: visitorError } = await query;

      if (!visitorError) {
        setVisitors(visitorData || []);
      }

      const channel = supabase
        .channel("guard-dashboard")
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "visitors" },
          (payload) => {
            if (isLockedRef.current) return;

            if (payload.eventType === "INSERT") {
              const newVisitor = payload.new as Visitor;
              if (!currentGateId || newVisitor.gate_id === currentGateId) {
                setVisitors((prev) => [newVisitor, ...prev]);
                toast({
                  type: "info",
                  title: "New visitor arrived",
                  description: `${newVisitor.name} is waiting for verification`,
                  duration: 4000,
                });
              }
            } else if (payload.eventType === "UPDATE") {
              if (
                payload.new.status === "checked_out" ||
                payload.new.status === "auto_checked_out"
              ) {
                setVisitors((prev) => prev.filter((v) => v.id !== payload.new.id));
              } else {
                setVisitors((prev) =>
                  prev.map((v) => (v.id === payload.new.id ? (payload.new as Visitor) : v))
                );
              }

              setInfoModalVisitor((prev) =>
                prev?.id === payload.new.id ? (payload.new as Visitor) : prev
              );
            } else if (payload.eventType === "DELETE") {
              setVisitors((prev) => prev.filter((v) => v.id !== payload.old.id));
            }
          }
        )
        .subscribe();

      setLoading(false);

      return () => {
        supabase.removeChannel(channel);
      };
    };

    const cleanup = initializeDashboard();
    return () => {
      cleanup.then((fn) => fn && fn());
    };
  }, [companyId, toast]);

  const handleLogout = async () => {
    await supabase.auth.signOut();
    router.push("/login");
  };

  const handleSendOTP = useCallback(
    async (id: string, phone: string) => {
      if (sendingOtpId === id) return;

      setSendingOtpId(id);

      try {
        let code = "";
        let isUnique = false;
        while (!isUnique) {
          code = Math.floor(1000 + Math.random() * 9000).toString();
          const { data } = await supabase
            .from("visitors")
            .select("id")
            .eq("otp_code", code)
            .eq("company_id", companyId)
            .in("status", ["pending", "checked_in"]);
          if (!data || data.length === 0) isUnique = true;
        }

        await supabase.from("visitors").update({ otp_code: code }).eq("id", id);
        setVerifyingId(id);
        setOtpInput("");

        const {
          data: { session },
        } = await supabase.auth.getSession();
        const response = await fetch("/api/sms", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : {}),
          },
          body: JSON.stringify({
            phone: phone,
            message: `Your building entry code is: ${code}`,
          }),
        });

        if (!response.ok) {
          throw new Error("Failed to send SMS");
        }

        toast({
          type: "success",
          title: "OTP sent",
          description: `Verification code sent to ${phone}`,
        });
      } catch (err) {
        console.error(err);
        toast({
          type: "error",
          title: "SMS failed",
          description: "Could not send verification code. Please try again.",
        });
      } finally {
        setSendingOtpId(null);
      }
    },
    [sendingOtpId, toast, companyId]
  );

  const handleConfirmOTP = useCallback(
    async (visitor: Visitor) => {
      const { data } = await supabase
        .from("visitors")
        .select("otp_code")
        .eq("id", visitor.id)
        .eq("company_id", companyId)
        .single();
      if (!data || data.otp_code !== otpInput.trim()) {
        toast({
          type: "error",
          title: "Invalid OTP",
          description: "The verification code is incorrect. Please try again.",
        });
        return;
      }

      try {
        await supabase
          .from("visitors")
          .update({
            status: "checked_in",
            checked_in_at: new Date().toISOString(),
          })
          .eq("id", visitor.id)
          .eq("company_id", companyId);

        toast({
          type: "success",
          title: "Visitor checked in",
          description: `${visitor.name} has been granted access`,
        });

        setVerifyingId(null);
      } catch (err) {
        console.error(err);
        toast({
          type: "error",
          title: "Check-in failed",
          description: "Could not check in visitor. Please try again.",
        });
      }
    },
    [otpInput, toast, companyId]
  );

  const handleCheckOut = useCallback(
    async (id: string) => {
      try {
        await supabase
          .from("visitors")
          .update({
            status: "checked_out",
            checked_out_at: new Date().toISOString(),
            otp_code: null,
          })
          .eq("id", id)
          .eq("company_id", companyId);

        toast({
          type: "success",
          title: "Visitor checked out",
          description: "Visitor has been checked out successfully",
        });
      } catch (err) {
        console.error(err);
        toast({
          type: "error",
          title: "Checkout failed",
          description: "Could not check out visitor. Please try again.",
        });
      }
    },
    [toast, companyId]
  );

  const handlePrintQr = useCallback(() => {
    const url = `${window.location.origin}/${companyId}/gate${guardGateId ? `?gateId=${guardGateId}` : ""}`;
    const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=500x500&data=${encodeURIComponent(url)}`;

    const printWindow = window.open("", "", "width=800,height=800");
    if (printWindow) {
      printWindow.document.write(`
        <html>
          <head>
            <title>Print Gate QR Code</title>
            <style>
              body { font-family: system-ui, -apple-system, sans-serif; display: flex; flex-direction: column; align-items: center; justify-content: center; height: 100vh; margin: 0; color: #0D2842; }
              .container { text-align: center; border: 2px dashed #DCE2EA; padding: 40px; border-radius: 16px; max-width: 500px; }
              h1 { margin-bottom: 8px; font-size: 32px; font-weight: 800; letter-spacing: -0.02em; }
              p { color: #4A5B70; margin-bottom: 28px; font-size: 16px; font-weight: 500; }
              img { width: 280px; height: 280px; display: block; margin: 0 auto; border-radius: 12px; }
              .footer { margin-top: 28px; font-size: 14px; color: #0A6A90; font-weight: 700; text-transform: uppercase; letter-spacing: 1.5px; }
              @media print {
                .container { border: none; padding: 0; }
              }
            </style>
          </head>
          <body>
            <div class="container">
              <h1>Scan to Check In</h1>
              <p>Point your smartphone camera at this code to register your visit.</p>
              <img src="${qrUrl}" onload="setTimeout(() => { window.print(); window.close(); }, 500);" />
              <div class="footer">${guardGateName}</div>
            </div>
          </body>
        </html>
      `);
      printWindow.document.close();
    }
  }, [companyId, guardGateId, guardGateName]);

  const handleCopyLink = useCallback(() => {
    const url = `${window.location.origin}/${companyId}/gate${guardGateId ? `?gateId=${guardGateId}` : ""}`;
    navigator.clipboard.writeText(url);
    toast({
      type: "success",
      title: "Link copied",
      description: "Gate check-in link copied to clipboard",
    });
  }, [companyId, guardGateId, toast]);

  const handleDeleteVisitor = (id: string) => {
    setConfirmTitle("Delete Visitor");
    setConfirmDescription("This will permanently remove the visitor record. This action cannot be undone.");
    setConfirmAction(() => {
      return async () => {
        try {
          await supabase.from("visitors").delete().eq("id", id).eq("company_id", companyId);
          toast({
            type: "success",
            title: "Visitor deleted",
            description: "The visitor record has been removed.",
          });
        } catch {
          toast({
            type: "error",
            title: "Delete failed",
            description: "Could not delete the visitor record. Please try again.",
          });
        }
      };
    });
    setShowConfirmDialog(true);
  };

  const filteredVisitors = visitors.filter((v) => {
    const query = searchTerm.toLowerCase();

    let matchesSearch =
      v.name?.toLowerCase().includes(query) ||
      v.phone?.includes(searchTerm) ||
      v.id_number?.includes(searchTerm) ||
      v.host_name?.toLowerCase().includes(query) ||
      v.vehicle_reg?.toLowerCase().includes(query);

    if (!matchesSearch && v.custom_data) {
      matchesSearch = Object.values(v.custom_data).some(
        (val) => val && typeof val === "string" && val.toLowerCase().includes(query)
      );
    }

    const matchesStatus = statusFilter === "all" || v.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  const totalToday = visitors.length;
  const checkedInCount = visitors.filter((v) => v.status === "checked_in").length;
  const pendingCount = visitors.filter((v) => v.status === "pending").length;

  const shortcuts = [
    { key: "F", description: "Focus search" },
    { key: "N", description: "Add new visitor" },
    { key: "Q", description: "Show QR code" },
    { key: "R", description: "Refresh dashboard" },
    { key: "1", description: "Filter: All" },
    { key: "2", description: "Filter: Pending" },
    { key: "3", description: "Filter: Checked In" },
    { key: "Esc", description: "Close modals" },
    { key: "?", description: "Show shortcuts" },
  ];

  const headerActions = (
    <div className="flex flex-wrap items-center gap-3">
      <Button
        variant="outline"
        onClick={handleLogout}
        className="h-10 px-4 rounded-lg border-white/25 bg-white/5 text-white hover:bg-white/15 hover:text-white"
      >
        <LogOut className="w-4 h-4 mr-2" /> Sign out
      </Button>
      <Button
        variant="outline"
        onClick={() => setShowQrModal(true)}
        className="h-10 px-4 rounded-lg border-white/25 bg-[#FFFFFF] text-[#0D2842] font-semibold hover:bg-[#E8EEF4]"
      >
        <QrCode className="w-4 h-4 mr-2 text-[#0A6A90]" /> Show QR
      </Button>
      {!isLocked && (
        <button
          type="button"
          onClick={() => setShowAddModal(true)}
          className="inline-flex items-center justify-center h-10 px-5 rounded-lg bg-[#0D2842] text-white text-sm font-semibold border-0 border-b-4 border-b-[#F68220] hover:bg-[#0A7BA7] transition-colors cursor-pointer"
        >
          <UserPlus className="w-4 h-4 mr-2 text-[#F68220]" /> New visitor
        </button>
      )}
      <button
        type="button"
        onClick={() => setShowShortcuts(true)}
        className="inline-flex items-center justify-center h-10 w-10 rounded-lg border border-white/20 bg-white/5 text-[#C9D3DF] hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
        title="Keyboard shortcuts (?)"
        aria-label="Keyboard shortcuts"
      >
        <Keyboard className="w-4 h-4" />
      </button>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F5F7FA] text-[#26384D] overflow-x-hidden">
      <PageHeader
        sectionLabel="GATE OPERATIONS"
        title={company?.name ? `${company.name} Gate Dashboard` : "Gate Dashboard"}
        description="Manage live visitor check-ins, OTP verification, and gate activity for your assigned station."
        actions={headerActions}
      />

      <main className="max-w-7xl mx-auto px-6 sm:px-10 py-8 space-y-8">
        {!isLocked && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
            <div className="bg-[#FFFFFF] border border-[#DCE2EA] rounded-[12px] p-6 flex items-center justify-between">
              <div>
                <p className="text-[12px] font-semibold tracking-[0.12em] text-[#0A6A90] uppercase">
                  Total Today
                </p>
                <h3 className="text-3xl font-bold text-[#0D2842] mt-1.5">{totalToday}</h3>
              </div>
              <div className="p-3 bg-[#E8EEF4] text-[#0A6A90] rounded-lg border border-[#DCE2EA]">
                <UserPlus className="w-6 h-6" />
              </div>
            </div>

            <div className="bg-[#FFFFFF] border border-[#DCE2EA] rounded-[12px] p-6 flex items-center justify-between">
              <div>
                <p className="text-[12px] font-semibold tracking-[0.12em] text-[#B4500A] uppercase">
                  Pending
                </p>
                <h3 className="text-3xl font-bold text-[#0D2842] mt-1.5">{pendingCount}</h3>
              </div>
              <div className="p-3 bg-[#FFF4EB] text-[#B4500A] rounded-lg border border-[#F68220]/30">
                <Clock className="w-6 h-6" />
              </div>
            </div>

            <div className="bg-[#FFFFFF] border border-[#DCE2EA] rounded-[12px] p-6 flex items-center justify-between">
              <div>
                <p className="text-[12px] font-semibold tracking-[0.12em] text-[#0A6A90] uppercase">
                  Checked In
                </p>
                <h3 className="text-3xl font-bold text-[#0D2842] mt-1.5">{checkedInCount}</h3>
              </div>
              <div className="p-3 bg-[#E8EEF4] text-[#0D2842] rounded-lg border border-[#DCE2EA]">
                <CheckCircle2 className="w-6 h-6" />
              </div>
            </div>
          </div>
        )}

        <div className="bg-[#FFFFFF] border border-[#DCE2EA] rounded-[12px] overflow-hidden">
          <div className="p-6 sm:p-8 border-b border-[#DCE2EA] flex flex-col gap-4">
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 w-full">
              <div>
                <p className="m-0 text-[12px] font-semibold tracking-[0.14em] text-[#0A6A90] uppercase">
                  ACTIVE LOG
                </p>
                <h2 className="m-0 mt-1 text-xl font-bold text-[#0D2842]">
                  Today&rsquo;s Active Visitors
                </h2>
              </div>

              <div className="flex flex-col sm:flex-row items-center gap-3 w-full md:w-auto">
                <div className="relative w-full sm:w-64">
                  <Search className="absolute left-3 top-3 h-4 w-4 text-[#4A5B70]" />
                  <Input
                    ref={searchInputRef}
                    placeholder="Search... (press F)"
                    className="h-[42px] pl-9 w-full rounded-lg border-[#C3CCD8] text-[#0D2842] bg-[#F8FAFC] focus:bg-white"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                  />
                </div>

                <div className="flex w-full sm:w-auto bg-[#F5F7FA] p-1 rounded-lg border border-[#DCE2EA] overflow-x-auto">
                  <button
                    type="button"
                    onClick={() => setStatusFilter("all")}
                    className={`flex-1 sm:flex-none px-4 py-1.5 text-sm font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                      statusFilter === "all"
                        ? "bg-[#0D2842] text-white"
                        : "text-[#4A5B70] hover:text-[#0D2842]"
                    }`}
                  >
                    All
                  </button>
                  <button
                    type="button"
                    onClick={() => setStatusFilter("pending")}
                    className={`flex-1 sm:flex-none px-4 py-1.5 text-sm font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                      statusFilter === "pending"
                        ? "bg-[#F68220] text-[#0D2842] font-semibold"
                        : "text-[#4A5B70] hover:text-[#0D2842]"
                    }`}
                  >
                    Pending
                  </button>
                  <button
                    type="button"
                    onClick={() => setStatusFilter("checked_in")}
                    className={`flex-1 sm:flex-none px-4 py-1.5 text-sm font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                      statusFilter === "checked_in"
                        ? "bg-[#0A6A90] text-white"
                        : "text-[#4A5B70] hover:text-[#0D2842]"
                    }`}
                  >
                    Checked In
                  </button>
                </div>
              </div>
            </div>
          </div>

          <div className="p-6 sm:p-8">
            {loading ? (
              <p className="text-[#4A5B70] py-6 text-sm">Loading visitor records...</p>
            ) : filteredVisitors.length === 0 ? (
              <div className="text-center py-10">
                <UserCircle className="w-12 h-12 text-[#C3CCD8] mx-auto mb-2.5" />
                <p className="text-[#4A5B70] text-sm">No active visitors match your search.</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow className="border-[#DCE2EA]">
                      <TableHead className="text-[#0D2842] font-semibold">Arrived</TableHead>
                      <TableHead className="text-[#0D2842] font-semibold">Visitor Details</TableHead>
                      <TableHead className="text-[#0D2842] font-semibold">Phone &amp; ID</TableHead>
                      <TableHead className="text-[#0D2842] font-semibold">Status</TableHead>
                      <TableHead className="text-right text-[#0D2842] font-semibold">Action</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredVisitors.map((visitor) => {
                      const hasCustomData =
                        visitor.custom_data &&
                        Object.values(visitor.custom_data).some(
                          (val) =>
                            typeof val === "string"
                              ? val.trim() !== ""
                              : val != null && String(val).trim() !== ""
                        );
                      const hasExtraInfo =
                        visitor.host_name || visitor.purpose || visitor.vehicle_reg || hasCustomData;

                      return (
                        <TableRow
                          key={visitor.id}
                          className="border-[#DCE2EA] hover:bg-[#F5F7FA]"
                        >
                          <TableCell className="font-medium text-[#4A5B70] whitespace-nowrap">
                            {new Date(visitor.created_at).toLocaleTimeString([], {
                              hour: "2-digit",
                              minute: "2-digit",
                            })}
                          </TableCell>

                          <TableCell>
                            <div className="flex items-center gap-3">
                              {visitor.photo_url ? (
                                <Image
                                  src={visitor.photo_url}
                                  alt={`${visitor.name}'s photo`}
                                  width={40}
                                  height={40}
                                  className="w-10 h-10 rounded-full object-cover border border-[#C3CCD8] cursor-pointer hover:opacity-80 transition-opacity bg-[#FFFFFF] shrink-0"
                                  onClick={() => setEnlargedPhoto(visitor.photo_url!)}
                                  unoptimized
                                />
                              ) : (
                                <div className="w-10 h-10 rounded-full bg-[#E8EEF4] flex items-center justify-center border border-[#DCE2EA] text-[#0A6A90] shrink-0">
                                  <UserCircle className="w-6 h-6" />
                                </div>
                              )}

                              <div className="flex items-center gap-2">
                                <span className="font-semibold text-[#0D2842] whitespace-nowrap">
                                  {visitor.name}
                                </span>

                                {hasExtraInfo && (
                                  <button
                                    type="button"
                                    onClick={() => setInfoModalVisitor(visitor)}
                                    className="text-[#0A6A90] bg-[#E8EEF4] hover:bg-[#DCE2EA] p-1.5 rounded-full transition-colors shrink-0 border border-[#DCE2EA] cursor-pointer"
                                    title="View Visit Info"
                                  >
                                    <Info className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            </div>
                          </TableCell>

                          <TableCell>
                            <div className="text-sm font-medium text-[#0D2842] whitespace-nowrap">
                              {visitor.phone || "—"}
                            </div>
                            <div className="text-xs text-[#4A5B70] whitespace-nowrap">
                              {visitor.id_number || "No ID"}
                            </div>
                          </TableCell>

                          <TableCell>
                            {visitor.status === "pending" ? (
                              <span className="inline-flex items-center rounded-md bg-[#FFF4EB] px-2.5 py-1 text-xs font-semibold text-[#B4500A] whitespace-nowrap border border-[#F68220]/30">
                                Pending
                              </span>
                            ) : (
                              <span className="inline-flex items-center rounded-md bg-[#E8EEF4] px-2.5 py-1 text-xs font-semibold text-[#0A6A90] whitespace-nowrap border border-[#0A6A90]/20">
                                Checked In
                              </span>
                            )}
                          </TableCell>

                          <TableCell className="text-right">
                            {visitor.status === "pending" ? (
                              verifyingId === visitor.id ? (
                                <div className="flex items-center justify-end gap-2">
                                  <input
                                    type="text"
                                    maxLength={4}
                                    placeholder="OTP"
                                    className="w-16 rounded-lg border border-[#C3CCD8] px-2 py-1 text-center text-sm text-[#0D2842] bg-[#FFFFFF]"
                                    value={otpInput}
                                    onChange={(e) => setOtpInput(e.target.value)}
                                    autoFocus
                                  />
                                  <button
                                    type="button"
                                    onClick={() => handleConfirmOTP(visitor)}
                                    className="h-8 px-3 rounded-lg bg-[#0D2842] text-white text-xs font-semibold border-b-2 border-b-[#F68220] hover:bg-[#0A7BA7] cursor-pointer"
                                  >
                                    Confirm
                                  </button>
                                  <Button
                                    size="sm"
                                    variant="ghost"
                                    onClick={() => setVerifyingId(null)}
                                    className="text-[#4A5B70]"
                                  >
                                    Cancel
                                  </Button>
                                </div>
                              ) : (
                                <Button
                                  size="sm"
                                  onClick={() => handleSendOTP(visitor.id, visitor.phone)}
                                  disabled={sendingOtpId === visitor.id}
                                  className="whitespace-nowrap bg-[#FFFFFF] hover:bg-[#F5F7FA] text-[#0D2842] font-semibold border border-[#0D2842] rounded-lg disabled:opacity-50"
                                >
                                  {sendingOtpId === visitor.id ? "Sending..." : "Verify & Send OTP"}
                                </Button>
                              )
                            ) : (
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => handleCheckOut(visitor.id)}
                                className="whitespace-nowrap bg-[#F5F7FA] hover:bg-[#E8EEF4] text-[#0D2842] font-semibold border border-[#C3CCD8] rounded-lg"
                              >
                                Check Out
                              </Button>
                            )}
                            {visitor.status === "pending" && (
                              <button
                                type="button"
                                onClick={() => handleDeleteVisitor(visitor.id)}
                                className="ml-2 h-8 px-2 rounded-lg border border-[#C3CCD8] bg-[#FFFFFF] text-[#4A5B70] text-xs font-semibold hover:bg-[#FFF4EB] hover:text-[#B4500A] transition-colors cursor-pointer shrink-0"
                                title="Delete visitor"
                              >
                                <X className="w-4 h-4" />
                              </button>
                            )}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
            )}
          </div>
        </div>
      </main>

      <AddVisitorModal
        isOpen={showAddModal}
        onClose={() => setShowAddModal(false)}
        companyId={companyId}
        requirePhoto={requirePhoto}
        askPhone={askPhone}
        askId={askId}
        askHost={askHost}
        askPurpose={askPurpose}
        askVehicle={askVehicle}
        guardGateId={guardGateId}
      />

      {showQrModal && companyId && (
        <div
          className="fixed inset-0 bg-[#0D2842]/75 z-[70] flex items-center justify-center p-4 backdrop-blur-xs"
          onClick={() => setShowQrModal(false)}
        >
          <Card
            className="w-full max-w-sm shadow-2xl relative border border-[#DCE2EA] rounded-[12px] overflow-hidden bg-[#FFFFFF]"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setShowQrModal(false)}
              className="absolute top-4 right-4 text-[#4A5B70] hover:text-[#0D2842] bg-[#F5F7FA] hover:bg-[#E8EEF4] rounded-lg p-1.5 transition-colors cursor-pointer"
            >
              <X size={18} />
            </button>
            <CardHeader className="pt-8 pb-2 text-center">
              <p className="text-[11px] font-semibold tracking-[0.14em] text-[#0A6A90] uppercase">
                {guardGateName}
              </p>
              <CardTitle className="text-2xl font-bold text-[#0D2842] tracking-tight">
                Scan to Register
              </CardTitle>
              <CardDescription className="text-[#4A5B70]">
                Visitor Self-Check-In
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col items-center justify-center p-6 space-y-6">
              <div className="p-4 bg-[#FFFFFF] border border-[#DCE2EA] rounded-xl">
                <Image
                  src={`https://api.qrserver.com/v1/create-qr-code/?size=250x250&data=${encodeURIComponent(
                    `${window.location.origin}/${companyId}/gate${guardGateId ? `?gateId=${guardGateId}` : ""}`
                  )}`}
                  alt="Check-in QR Code"
                  width={250}
                  height={250}
                  className="rounded-lg"
                  unoptimized
                />
              </div>
              <p className="text-sm text-[#4A5B70] text-center max-w-[260px]">
                Have the visitor scan this code with their phone camera to open the registration form.
              </p>
              <div className="flex gap-3 w-full">
                <Button
                  variant="outline"
                  className="flex-1 h-11 rounded-lg border-[#0D2842] text-[#0D2842] font-semibold"
                  onClick={handleCopyLink}
                >
                  Copy Link
                </Button>
                <button
                  type="button"
                  className="flex-1 h-11 rounded-lg bg-[#0D2842] hover:bg-[#0A7BA7] text-white text-sm font-semibold border-b-4 border-b-[#F68220] inline-flex items-center justify-center transition-colors cursor-pointer"
                  onClick={handlePrintQr}
                >
                  <Printer className="w-4 h-4 mr-2 text-[#F68220]" /> Print QR
                </button>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {infoModalVisitor && (
        <div className="fixed inset-0 bg-[#0D2842]/75 z-[70] flex items-center justify-center p-4 backdrop-blur-xs">
          <Card className="w-full max-w-sm shadow-2xl relative border border-[#DCE2EA] rounded-[12px] overflow-hidden bg-[#FFFFFF] max-h-[80vh] overflow-y-auto">
            <button
              type="button"
              onClick={() => setInfoModalVisitor(null)}
              className="absolute top-4 right-4 text-[#4A5B70] hover:text-[#0D2842] bg-[#F5F7FA] hover:bg-[#E8EEF4] rounded-lg p-1.5 transition-colors cursor-pointer"
            >
              <X size={18} />
            </button>
            <CardHeader className="pt-8 pb-4 border-b border-[#DCE2EA]">
              <p className="text-[11px] font-semibold tracking-[0.14em] text-[#0A6A90] uppercase">
                Visitor Record
              </p>
              <CardTitle className="text-xl font-bold text-[#0D2842]">Visit Details</CardTitle>
              <CardDescription className="text-[#4A5B70]">
                Extra information provided by {infoModalVisitor.name}.
              </CardDescription>
            </CardHeader>
            <CardContent className="p-6 space-y-5 bg-[#F5F7FA]">
              {infoModalVisitor.host_name && (
                <div>
                  <p className="text-xs font-semibold text-[#0A6A90] uppercase tracking-[0.12em] mb-1">
                    Host Name
                  </p>
                  <p className="font-semibold text-[#0D2842] text-base">
                    {infoModalVisitor.host_name}
                  </p>
                </div>
              )}

              {infoModalVisitor.host_name && (
                <div>
                  <p className="text-xs font-semibold text-[#0A6A90] uppercase tracking-[0.12em] mb-1">
                    Host Status
                  </p>
                  {infoModalVisitor.host_confirmed ? (
                    <div className="flex items-center text-[#0A6A90] font-semibold text-sm mt-1">
                      <ShieldCheck className="w-5 h-5 mr-1.5" />
                      Host confirmed arrival
                    </div>
                  ) : (
                    <div className="flex items-center text-[#B4500A] font-semibold text-sm mt-1">
                      <Clock className="w-5 h-5 mr-1.5 text-[#F68220]" />
                      Pending host confirmation
                    </div>
                  )}
                </div>
              )}

              {infoModalVisitor.purpose && (
                <div>
                  <p className="text-xs font-semibold text-[#0A6A90] uppercase tracking-[0.12em] mb-1">
                    Purpose of Visit
                  </p>
                  <p className="font-medium text-[#0D2842] text-base">
                    {infoModalVisitor.purpose}
                  </p>
                </div>
              )}

              {infoModalVisitor.vehicle_reg && (
                <div>
                  <p className="text-xs font-semibold text-[#0A6A90] uppercase tracking-[0.12em] mb-1">
                    Vehicle Registration
                  </p>
                  <p className="font-mono font-semibold text-[#0D2842] text-base">
                    {infoModalVisitor.vehicle_reg}
                  </p>
                </div>
              )}

              {infoModalVisitor.custom_data &&
                Object.entries(infoModalVisitor.custom_data).map(([fieldId, value]) => {
                  if (
                    typeof value !== "string" ||
                    value.trim() === ""
                  ) {
                    return null;
                  }
                  const label = customFieldLabels[fieldId] || "Custom Field";
                  return (
                    <div key={fieldId}>
                      <p className="text-xs font-semibold text-[#0A6A90] uppercase tracking-[0.12em] mb-1">
                        {label}
                      </p>
                      <p className="font-medium text-[#0D2842] text-base">{value}</p>
                    </div>
                  );
                })}
            </CardContent>
          </Card>
        </div>
      )}

      {enlargedPhoto && (
        <div
          className="fixed inset-0 bg-[#0D2842]/95 z-[80] flex flex-col items-center justify-center p-4 cursor-pointer backdrop-blur-xs"
          onClick={() => setEnlargedPhoto(null)}
        >
          <div className="relative max-w-2xl w-full flex flex-col items-center">
            <button
              type="button"
              className="absolute -top-12 right-0 text-white/80 hover:text-[#F68220] transition-colors p-2 cursor-pointer"
              onClick={(e) => {
                e.stopPropagation();
                setEnlargedPhoto(null);
              }}
            >
              <X size={32} />
            </button>
            <Image
              src={enlargedPhoto}
              alt="Enlarged security photo"
              width={1000}
              height={1000}
              className="w-full h-auto rounded-xl shadow-2xl border-2 border-[#F68220] object-contain max-h-[85vh]"
              onClick={(e) => e.stopPropagation()}
              unoptimized
            />
          </div>
        </div>
      )}

      {showShortcuts && (
        <div
          className="fixed inset-0 bg-[#0D2842]/75 z-[70] flex items-center justify-center p-4 backdrop-blur-xs"
          onClick={() => setShowShortcuts(false)}
        >
          <Card
            className="w-full max-w-md shadow-2xl relative border border-[#DCE2EA] rounded-[12px] overflow-hidden bg-[#FFFFFF]"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setShowShortcuts(false)}
              className="absolute top-4 right-4 text-[#4A5B70] hover:text-[#0D2842] bg-[#F5F7FA] hover:bg-[#E8EEF4] rounded-lg p-1.5 transition-colors cursor-pointer"
            >
              <X size={18} />
            </button>
            <CardHeader className="pt-8 pb-2 text-center">
              <p className="text-[11px] font-semibold tracking-[0.14em] text-[#0A6A90] uppercase">
                NAVIGATION
              </p>
              <CardTitle className="text-2xl font-bold text-[#0D2842] tracking-tight flex items-center justify-center gap-2">
                <Keyboard className="w-5 h-5 text-[#F68220]" /> Keyboard Shortcuts
              </CardTitle>
            </CardHeader>
            <CardContent className="p-6 space-y-4">
              <div className="grid grid-cols-2 gap-3">
                {shortcuts.map(({ key, description }) => (
                  <div
                    key={key}
                    className="flex items-center gap-3 p-3 bg-[#F5F7FA] rounded-lg border border-[#DCE2EA]"
                  >
                    <kbd className="px-2.5 py-1 bg-[#0D2842] text-white text-xs font-mono rounded border-b-2 border-b-[#F68220] min-w-[44px] text-center">
                      {key}
                    </kbd>
                    <span className="text-xs font-medium text-[#0D2842]">{description}</span>
                  </div>
                ))}
              </div>
              <p className="text-xs text-[#4A5B70] text-center pt-3 border-t border-[#DCE2EA]">
                Press{" "}
                <kbd className="px-1.5 py-0.5 bg-[#E8EEF4] rounded text-[#0D2842] font-mono">
                  ?
                </kbd>{" "}
                to toggle this help
              </p>
            </CardContent>
          </Card>
        </div>
      )}

      <ConfirmDialog
        isOpen={showConfirmDialog}
        title={confirmTitle}
        description={confirmDescription}
        confirmLabel="Delete"
        cancelLabel="Cancel"
        onConfirm={() => {
          if (confirmAction) {
            void confirmAction();
          }
          setConfirmAction(null);
        }}
        onClose={() => {
          setShowConfirmDialog(false);
          setConfirmAction(null);
        }}
      />
    </div>
  );
}
