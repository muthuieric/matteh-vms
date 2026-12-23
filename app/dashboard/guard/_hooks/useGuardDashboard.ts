"use client";

import { useEffect, useState, useRef, useCallback } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { authedFetch } from "@/lib/client-api";
import { signOut } from "@/lib/client-auth";
import { useCompanyProfile } from "@/hooks/useCompanyProfile";
import { useToast } from "@/components/ui/toast";

export type Visitor = {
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

type Shortcut = { key: string; description: string };

const IDLE_LOCK_MS = 10 * 60 * 1000; // 10 minutes of inactivity

function mergeUniqueVisitors(existing: Visitor[], incoming: Visitor[]): Visitor[] {
  const byId = new Map<string, Visitor>();
  for (const row of existing) byId.set(row.id, row);
  for (const row of incoming) byId.set(row.id, row);

  return Array.from(byId.values()).sort(
    (a, b) => Date.parse(b.created_at) - Date.parse(a.created_at)
  );
}

export function useGuardDashboard() {
  const router = useRouter();
  const { toast } = useToast();
  const { companyId, company, isLocked, loading: profileLoading } = useCompanyProfile();

  const [visitors, setVisitors] = useState<Visitor[]>([]);
  const [loading, setLoading] = useState(true);
  const [idleLock, setIdleLock] = useState(false);

  const idleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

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

  const searchInputRef = useRef<HTMLInputElement>(null);
  const isLockedRef = useRef(isLocked);
  const guardGateIdRef = useRef<string | null>(null);

  useEffect(() => {
    isLockedRef.current = isLocked;
  }, [isLocked]);

  // Idle auto-lock for shared guard tablets: lock after inactivity and require re-auth.
  const resetIdleTimer = useCallback(() => {
    if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
    if (idleLock) return; // already locked; wait for explicit unlock
    idleTimerRef.current = setTimeout(() => {
      setIdleLock(true);
    }, IDLE_LOCK_MS);
  }, [idleLock]);

  useEffect(() => {
    const handleActivity = () => {
      if (idleLock) return;
      resetIdleTimer();
    };
    window.addEventListener("mousedown", handleActivity, true);
    window.addEventListener("mousemove", handleActivity, true);
    window.addEventListener("keypress", handleActivity, true);
    window.addEventListener("touchstart", handleActivity, true);
    window.addEventListener("scroll", handleActivity, true);

    resetIdleTimer();

    return () => {
      window.removeEventListener("mousedown", handleActivity, true);
      window.removeEventListener("mousemove", handleActivity, true);
      window.removeEventListener("keypress", handleActivity, true);
      window.removeEventListener("touchstart", handleActivity, true);
      window.removeEventListener("scroll", handleActivity, true);
      if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
    };
  }, [idleLock, resetIdleTimer]);

  const refreshVisitors = useCallback(async () => {
    if (!companyId) return;
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    let query = supabase
      .from("visitors")
      .select("*")
      .eq("company_id", companyId)
      .gte("created_at", startOfToday.toISOString())
      .in("status", ["pending", "checked_in"])
      .order("created_at", { ascending: false });

    if (guardGateIdRef.current) {
      query = query.eq("gate_id", guardGateIdRef.current);
    }

    const { data: visitorData, error: visitorError } = await query;
    if (!visitorError) {
      setVisitors(mergeUniqueVisitors([], (visitorData as Visitor[]) || []));
    }
  }, [companyId]);

  useEffect(() => {
    if (!companyId) {
      setLoading(false);
      return;
    }

    const initializeDashboard = async () => {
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
      guardGateIdRef.current = currentGateId;

      if (currentGateId) {
        const { data: gateData } = await supabase
          .from("gates")
          .select("name")
          .eq("id", currentGateId)
          .single();

        if (gateData) setGuardGateName(gateData.name);
      }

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
        const { error: autoCheckoutError } = await supabase
          .from("visitors")
          .update({
            status: "auto_checked_out",
            checked_out_at: new Date().toISOString(),
            otp_code: null,
          })
          .eq("company_id", companyId)
          .in("status", ["pending", "checked_in"])
          .lt("created_at", startOfToday.toISOString());
        if (autoCheckoutError) throw autoCheckoutError;
      } catch (err) {
        toast({
          type: "error",
          title: "Auto-checkout failed",
          description: err instanceof Error ? err.message : "Unable to close yesterday's visits.",
        });
      }

      await refreshVisitors();

      const channel = supabase
        .channel(`guard-dashboard-${companyId}-${currentGateId ?? "all"}`)
        .on(
          "postgres_changes",
          {
            event: "*",
            schema: "public",
            table: "visitors",
            filter: `company_id=eq.${companyId}`,
          },
          (payload) => {
            if (isLockedRef.current) return;

            if (payload.eventType === "INSERT") {
              const newVisitor = payload.new as Visitor;
              if (currentGateId && newVisitor.gate_id !== currentGateId) return;

              let isNew = false;
              setVisitors((prev) => {
                isNew = !prev.some((v) => v.id === newVisitor.id);
                return mergeUniqueVisitors(prev, [newVisitor]);
              });

              if (isNew) {
                toast({
                  type: "info",
                  title: "New visitor arrived",
                  description: `${newVisitor.name} is waiting for verification`,
                  duration: 4000,
                });
              }
            } else if (payload.eventType === "UPDATE") {
              const updated = payload.new as Visitor;
              if (
                updated.status === "checked_out" ||
                updated.status === "auto_checked_out"
              ) {
                setVisitors((prev) => prev.filter((v) => v.id !== updated.id));
              } else {
                setVisitors((prev) => mergeUniqueVisitors(prev, [updated]));
              }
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
  }, [companyId, toast, refreshVisitors]);

  const handleLogout = async () => {
    try {
      await signOut();
      router.push("/login");
    } catch (err) {
      toast({
        type: "error",
        title: "Sign out failed",
        description: err instanceof Error ? err.message : "Could not sign out.",
      });
    }
  };

  // Re-auth gate: sign out and force login on the shared tablet.
  const handleUnlock = async () => {
    await handleLogout();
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

        await supabase
          .from("visitors")
          .update({ otp_code: code })
          .eq("id", id)
          .eq("company_id", companyId);
        setVerifyingId(id);
        setOtpInput("");

        const response = await authedFetch("/api/sms", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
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
        toast({
          type: "error",
          title: "SMS failed",
          description:
            err instanceof Error ? err.message : "Could not send verification code. Please try again.",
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
        const { error } = await supabase
          .from("visitors")
          .update({
            status: "checked_in",
            checked_in_at: new Date().toISOString(),
          })
          .eq("id", visitor.id)
          .eq("company_id", companyId);
        if (error) throw error;

        toast({
          type: "success",
          title: "Visitor checked in",
          description: `${visitor.name} has been granted access`,
        });

        setVerifyingId(null);
      } catch (err) {
        toast({
          type: "error",
          title: "Check-in failed",
          description:
            err instanceof Error ? err.message : "Could not check in visitor. Please try again.",
        });
      }
    },
    [otpInput, toast, companyId]
  );

  const handleCheckOut = useCallback(
    async (id: string) => {
      try {
        const { error } = await supabase
          .from("visitors")
          .update({
            status: "checked_out",
            checked_out_at: new Date().toISOString(),
            otp_code: null,
          })
          .eq("id", id)
          .eq("company_id", companyId);
        if (error) throw error;

        toast({
          type: "success",
          title: "Visitor checked out",
          description: "Visitor has been checked out successfully",
        });
      } catch (err) {
        toast({
          type: "error",
          title: "Checkout failed",
          description:
            err instanceof Error ? err.message : "Could not check out visitor. Please try again.",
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
    return {
      title: "Delete Visitor",
      description: "This will permanently remove the visitor record. This action cannot be undone.",
      action: async () => {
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
      },
    };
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

  const shortcuts: Shortcut[] = [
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

  return {
    company,
    isLocked,
    profileLoading,
    visitors,
    loading,
    guardGateId,
    guardGateName,
    customFieldLabels,
    searchTerm,
    setSearchTerm,
    statusFilter,
    setStatusFilter,
    requirePhoto,
    askPhone,
    askId,
    askHost,
    askPurpose,
    askVehicle,
    verifyingId,
    setVerifyingId,
    sendingOtpId,
    otpInput,
    setOtpInput,
    searchInputRef,
    filteredVisitors,
    totalToday,
    checkedInCount,
    pendingCount,
    shortcuts,
    refreshVisitors,
    idleLock,
    handleUnlock,
    handleLogout,
    handleSendOTP,
    handleConfirmOTP,
    handleCheckOut,
    handlePrintQr,
    handleCopyLink,
    handleDeleteVisitor,
  };
}