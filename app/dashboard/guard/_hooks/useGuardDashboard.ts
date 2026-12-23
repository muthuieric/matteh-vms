"use client";

import { useEffect, useMemo, useState, useRef, useCallback } from "react";
import { useRouter } from "next/navigation";
import QRCode from "qrcode";
import { supabase } from "@/lib/supabase";
import { authedFetch } from "@/lib/client-api";
import { signOut } from "@/lib/client-auth";
import { copyTextToClipboard } from "@/lib/clipboard";
import { userMessage } from "@/lib/user-message";
import { useCompanyProfile } from "@/hooks/useCompanyProfile";
import { useToast } from "@/components/ui/toast";
import { readMissingDetails, type MissingDetails } from "../_components/MissingDetailsForm";
import { kenyaDayStart } from "@/lib/visitors/dates";
import { RESEND_COOLDOWN_SECONDS, type GateVisitor } from "@/lib/visitors/types";

// Realtime announces a change at once. The list is also reloaded on a timer, so a missed
// or broken Realtime connection cannot hide a visitor who is waiting.
const REFRESH_UNCONFIRMED_MS = 15 * 1000;
const REFRESH_LIVE_MS = 60 * 1000;
// Photo links last 15 minutes. An earlier link is kept until it is this old, so that
// photos are not downloaded again on every reload.
const PHOTO_LINK_REUSE_MS = 8 * 60 * 1000;
// A code works for 5 minutes. Within this time Verify reopens the code box for it.
const CODE_REUSE_MS = 4 * 60 * 1000;
const IDLE_LOCK_MS = 10 * 60 * 1000; // 10 minutes of inactivity

export function useGuardDashboard() {
  const router = useRouter();
  const { toast } = useToast();
  const { companyId, company, lock } = useCompanyProfile();
  // In a soft lock the gate works as usual.
  const isLocked = lock === "hard";

  const [visitors, setVisitors] = useState<GateVisitor[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [idleLock, setIdleLock] = useState(false);

  const idleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [gate, setGate] = useState<{ id: string; name: string } | null>(null);
  const guardGateId = gate?.id ?? null;
  const guardGateName = gate?.name ?? "All Gates";

  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "pending" | "checked_in">("all");

  const customFields = useMemo(
    () => (company?.custom_fields ?? []).filter((field) => field.active),
    [company?.custom_fields]
  );
  const customFieldLabels = useMemo(
    () => Object.fromEntries((company?.custom_fields ?? []).map((field) => [field.id, field.label])),
    [company?.custom_fields]
  );

  const [verifyingId, setVerifyingId] = useState<string | null>(null);
  const [sendingOtpId, setSendingOtpId] = useState<string | null>(null);
  const [otpInput, setOtpInput] = useState("");
  /** When each visitor can be sent another code. */
  const [resendReadyAt, setResendReadyAt] = useState<Record<string, number>>({});

  const searchInputRef = useRef<HTMLInputElement>(null);
  const knownIdsRef = useRef<Set<string> | null>(null);
  const photoLinksRef = useRef(new Map<string, { url: string; at: number }>());
  const refreshCountRef = useRef({ started: 0, shown: 0 });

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

  /** Quiet reloads run on a timer and leave the reload button alone. */
  const refreshVisitors = useCallback(async ({ quiet = false } = {}) => {
    if (!companyId || isLocked) {
      setLoading(false);
      return;
    }
    const request = ++refreshCountRef.current.started;
    /** False when a later request was answered first: this answer is out of date. */
    const isNewest = () => {
      if (request < refreshCountRef.current.shown) return false;
      refreshCountRef.current.shown = request;
      return true;
    };
    if (!quiet) setRefreshing(true);
    try {
      const response = await authedFetch("/api/guard/visitors");
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || "The visitors could not be loaded.");

      if (!isNewest()) return;

      const now = Date.now();
      const links = new Map<string, { url: string; at: number }>();
      const loaded = (result.visitors as GateVisitor[]).map((visitor) => {
        if (!visitor.photo_url) return visitor;
        const earlier = photoLinksRef.current.get(visitor.id);
        const link =
          earlier && now - earlier.at < PHOTO_LINK_REUSE_MS
            ? earlier
            : { url: visitor.photo_url, at: now };
        links.set(visitor.id, link);
        return { ...visitor, photo_url: link.url };
      });
      photoLinksRef.current = links;
      const known = knownIdsRef.current;
      const arrived = known
        ? loaded.filter((visitor) => visitor.status === "pending" && !known.has(visitor.id))
        : [];
      knownIdsRef.current = new Set(loaded.map((visitor) => visitor.id));
      setVisitors(loaded);
      setGate(result.gate);
      setLoadError(null);
      for (const visitor of arrived) {
        toast({
          type: "info",
          title: "New visitor at the gate",
          description: `${visitor.name} is waiting to be let in.`,
          duration: 4000,
        });
      }
    } catch (err) {
      if (isNewest()) setLoadError(userMessage(err, "Check your connection and try again."));
    } finally {
      if (!quiet) setRefreshing(false);
      setLoading(false);
    }
  }, [companyId, isLocked, toast]);

  // Realtime rows carry ids and a status only; the details come from the API.
  useEffect(() => {
    if (!companyId || isLocked) return;

    let active = true;
    /** True once an event has arrived; being subscribed alone does not prove that they do. */
    let live = false;
    let pending: ReturnType<typeof setTimeout> | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const scheduleRefresh = (delay: number) => {
      clearTimeout(pending);
      pending = setTimeout(() => void refreshVisitors(), delay);
    };
    scheduleRefresh(0);

    const poll = () => {
      timer = setTimeout(
        async () => {
          if (!document.hidden) await refreshVisitors({ quiet: true });
          if (active) poll();
        },
        live ? REFRESH_LIVE_MS : REFRESH_UNCONFIRMED_MS
      );
    };
    poll();

    // A tablet that wakes up or comes back online may have missed events.
    const catchUp = () => {
      if (!document.hidden) scheduleRefresh(0);
    };
    document.addEventListener("visibilitychange", catchUp);
    window.addEventListener("online", catchUp);

    const channel = supabase
      .channel(`guard-dashboard-${companyId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "visitor_status",
          filter: `company_id=eq.${companyId}`,
        },
        () => {
          live = true;
          scheduleRefresh(300);
        }
      )
      .subscribe((status, error) => {
        if (!active) return;
        if (status === "SUBSCRIBED") {
          // Whatever happened while the connection was being made.
          scheduleRefresh(0);
          return;
        }
        live = false;
        console.warn("Live visitor updates are off, reloading on a timer:", status, error?.message);
      });

    return () => {
      active = false;
      clearTimeout(pending);
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", catchUp);
      window.removeEventListener("online", catchUp);
      void supabase.removeChannel(channel);
    };
  }, [companyId, isLocked, refreshVisitors]);

  const handleLogout = async () => {
    try {
      await signOut();
      router.push("/login");
    } catch (err) {
      toast({
        type: "error",
        title: "Sign out failed",
        description: userMessage(err, "Check your connection and try again."),
      });
    }
  };

  // Re-auth gate: sign out and force login on the shared tablet.
  const handleUnlock = async () => {
    await handleLogout();
  };

  /** Set when the server refused a check-in because required details are missing. */
  const [missingDetails, setMissingDetails] = useState<MissingDetails | null>(null);

  const [busyIds, setBusyIds] = useState<ReadonlySet<string>>(new Set());
  const busyRef = useRef(new Set<string>());
  const markBusy = useCallback((id: string, busy: boolean) => {
    if (busy) busyRef.current.add(id);
    else busyRef.current.delete(id);
    setBusyIds(new Set(busyRef.current));
  }, []);

  /** Runs one action on a visitor, reports the result and reloads the list. */
  const runVisitorAction = useCallback(
    async (
      visitorId: string,
      action: "" | "/check-in" | "/check-out",
      init: { method: "POST" | "DELETE"; body?: Record<string, unknown> },
      messages: { success: string; failure: string }
    ): Promise<boolean> => {
      // A second tap must not send the request again.
      if (busyRef.current.has(visitorId)) return false;
      markBusy(visitorId, true);
      try {
        const response = await authedFetch(`/api/visitors/${visitorId}${action}`, {
          method: init.method,
          headers: { "Content-Type": "application/json" },
          body: init.body ? JSON.stringify(init.body) : undefined,
        });
        const result = await response.json().catch(() => ({}));
        const missing = readMissingDetails(result);
        if (missing) {
          setMissingDetails(missing);
          return false;
        }
        if (!response.ok) throw new Error(result.error || "Please try again.");
        toast({ type: "success", title: messages.success });
        await refreshVisitors();
        return true;
      } catch (err) {
        toast({
          type: "error",
          title: messages.failure,
          description: userMessage(err, "Please try again."),
        });
        return false;
      } finally {
        markBusy(visitorId, false);
      }
    },
    [markBusy, refreshVisitors, toast]
  );

  const handleDetailsSaved = useCallback(async () => {
    setMissingDetails(null);
    toast({ type: "success", title: "Details saved", description: "You can check the visitor in now." });
    await refreshVisitors();
  }, [refreshVisitors, toast]);

  const startVerification = useCallback((id: string | null) => {
    setVerifyingId(id);
    setOtpInput("");
  }, []);

  /** Opens the code box for a visitor who was just texted. */
  const awaitCode = useCallback(
    (visitorId: string) => {
      const readyAt = Date.now() + RESEND_COOLDOWN_SECONDS * 1000;
      setResendReadyAt((current) => ({ ...current, [visitorId]: readyAt }));
      startVerification(visitorId);
    },
    [startVerification]
  );

  /** Also used to resend: the new code replaces the earlier one. */
  const handleSendOTP = useCallback(
    async (visitor: GateVisitor) => {
      setSendingOtpId(visitor.id);
      try {
        const response = await authedFetch(`/api/visitors/${visitor.id}/code`, { method: "POST" });
        const result = await response.json().catch(() => ({}));
        // Set even when the SMS provider did not answer, as the text may still arrive.
        if (result.resendAfter || result.code === "code_recently_sent") awaitCode(visitor.id);
        if (!response.ok) throw new Error(result.error || "Please try again.");
        toast({ type: "success", title: `Code sent to ${visitor.phone}` });
      } catch (err) {
        toast({
          type: "error",
          title: "Code not sent",
          description: userMessage(err, "Please try again."),
        });
      } finally {
        setSendingOtpId(null);
      }
    },
    [awaitCode, toast]
  );

  /** Texts the visitor a code and opens the box to type it in. */
  const handleVerify = useCallback(
    (visitor: GateVisitor) => {
      const readyAt = resendReadyAt[visitor.id];
      // After Cancel, the code the visitor already has still works.
      if (readyAt && Date.now() < readyAt + CODE_REUSE_MS) startVerification(visitor.id);
      else void handleSendOTP(visitor);
    },
    [handleSendOTP, resendReadyAt, startVerification]
  );

  /** The visitor joins the same queue as those who registered on their own phone. */
  const handleVisitorAdded = useCallback(
    (added: { id: string }) => {
      // The guard has just typed the form, so this is not announced as a new arrival.
      knownIdsRef.current?.add(added.id);
      toast({
        type: "success",
        title: "Visitor added",
        description: "Press Verify to let them in.",
      });
      void refreshVisitors();
    },
    [refreshVisitors, toast]
  );

  const handleConfirmOTP = useCallback(
    async (visitor: GateVisitor) => {
      const done = await runVisitorAction(
        visitor.id,
        "/check-in",
        { method: "POST", body: { code: otpInput } },
        { success: `${visitor.name} checked in`, failure: "Check-in failed" }
      );
      if (done) startVerification(null);
    },
    [otpInput, runVisitorAction, startVerification]
  );

  const handleCheckInWithoutCode = useCallback(
    (visitor: GateVisitor) =>
      runVisitorAction(
        visitor.id,
        "/check-in",
        { method: "POST", body: { inPerson: true } },
        { success: `${visitor.name} checked in`, failure: "Check-in failed" }
      ),
    [runVisitorAction]
  );

  const handleCheckOut = useCallback(
    (visitor: GateVisitor) =>
      runVisitorAction(
        visitor.id,
        "/check-out",
        { method: "POST" },
        { success: `${visitor.name} checked out`, failure: "Check-out failed" }
      ),
    [runVisitorAction]
  );

  const handleDeleteVisitor = useCallback(
    (visitor: GateVisitor) =>
      runVisitorAction(
        visitor.id,
        "",
        { method: "DELETE" },
        { success: "Registration removed", failure: "Registration not removed" }
      ),
    [runVisitorAction]
  );

  const gateLink = companyId
    ? `${typeof window === "undefined" ? "" : window.location.origin}/${companyId}/gate${guardGateId ? `?gateId=${guardGateId}` : ""}`
    : null;

  const handlePrintQr = useCallback(async () => {
    if (!gateLink) return;
    const printWindow = window.open("", "", "width=800,height=800");
    if (!printWindow) {
      toast({
        type: "error",
        title: "The print window was blocked",
        description: "Allow pop-ups for this site in the browser, then press Print again.",
      });
    } else {
      const qrUrl = await QRCode.toDataURL(gateLink, { width: 500, margin: 2 });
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
              <img src="${qrUrl}" alt="" />
              <div class="footer"></div>
            </div>
          </body>
        </html>
      `);
      // Set as text: a gate name must not be able to add markup to this window.
      printWindow.document.querySelector(".footer")!.textContent = guardGateName;
      printWindow.document.close();
      setTimeout(() => {
        printWindow.print();
        printWindow.close();
      }, 500);
    }
  }, [gateLink, guardGateName, toast]);

  const handleCopyLink = useCallback(async () => {
    if (!gateLink) return;
    const copied = await copyTextToClipboard(gateLink);
    toast(
      copied
        ? { type: "success", title: "Link copied" }
        : {
            type: "error",
            title: "Link not copied",
            description: "The browser refused. Show the QR code instead.",
          }
    );
  }, [gateLink, toast]);

  // Visitors from earlier days who have not checked out are in the list too.
  const dayStart = kenyaDayStart().getTime();
  const totalToday = visitors.filter((v) => Date.parse(v.created_at) >= dayStart).length;
  const checkedInCount = visitors.filter((v) => v.status === "checked_in").length;
  const pendingCount = visitors.filter((v) => v.status !== "checked_in").length;

  return {
    company,
    isLocked,
    visitors,
    loading,
    loadError,
    refreshing,
    busyIds,
    guardGateId,
    guardGateName,
    gateLink,
    customFieldLabels,
    searchTerm,
    setSearchTerm,
    statusFilter,
    setStatusFilter,
    customFields,
    verifyingId,
    startVerification,
    sendingOtpId,
    resendReadyAt,
    otpInput,
    setOtpInput,
    searchInputRef,
    totalToday,
    checkedInCount,
    pendingCount,
    refreshVisitors,
    idleLock,
    handleUnlock,
    handleSendOTP,
    handleVerify,
    handleVisitorAdded,
    handleConfirmOTP,
    handleCheckInWithoutCode,
    handleCheckOut,
    handlePrintQr,
    handleCopyLink,
    handleDeleteVisitor,
    missingDetails,
    setMissingDetails,
    handleDetailsSaved,
  };
}