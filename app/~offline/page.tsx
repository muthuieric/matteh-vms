"use client";

import { useEffect, useState } from "react";
import { RefreshCw, WifiOff, Loader2, Shield } from "lucide-react";
import { Button } from "@/components/ui/button";
import { BRAND_NAME } from "@/lib/brand";

export default function OfflinePage() {
  const [online, setOnline] = useState(false);

  useEffect(() => {
    const updateOnline = () => setOnline(navigator.onLine);
    updateOnline();
    window.addEventListener("online", updateOnline);
    window.addEventListener("offline", updateOnline);
    return () => {
      window.removeEventListener("online", updateOnline);
      window.removeEventListener("offline", updateOnline);
    };
  }, []);

  useEffect(() => {
    if (!online) return;
    const timer = window.setTimeout(() => {
      window.location.reload();
    }, 1200);
    return () => window.clearTimeout(timer);
  }, [online]);

  const handleReload = () => window.location.reload();

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#0D2842] p-4 relative overflow-hidden">
      <div
        className="pointer-events-none absolute right-0 bottom-0 w-0 h-0 border-solid border-transparent border-[#0A7BA7]/25"
        style={{ borderWidth: "0 0 220px 220px" }}
        aria-hidden="true"
      />

      <div className="w-full max-w-md rounded-[16px] border border-white/15 bg-[#FFFFFF] text-[#26384D] relative z-10 overflow-hidden">
        <div className="h-2.5 w-full bg-[#F68220]" />

        <div className="text-center px-6 pt-7 pb-5 border-b border-[#DCE2EA] bg-[#F8FAFC]">
          <div className="mx-auto mb-3.5 flex h-12 w-12 items-center justify-center rounded-xl border border-[#DCE2EA] bg-[#0D2842] text-[#F68220]">
            <WifiOff className="h-6 w-6" />
          </div>
          <p className="m-0 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#0A6A90]">
            {BRAND_NAME}
          </p>
          <h1 className="m-0 mt-1 text-2xl font-bold text-[#0D2842] tracking-tight">
            No Internet Connection
          </h1>
          <p className="m-0 mt-1.5 text-sm text-[#4A5B70]">
            You are currently offline. Local gate actions remain queued.
          </p>
        </div>

        <div className="p-6 space-y-4">
          <div className="rounded-xl border border-[#F68220]/35 bg-[#FFF4EB] p-4 text-center">
            <Shield className="mx-auto mb-2 h-5 w-5 text-[#F68220]" />
            <p className="m-0 text-sm font-bold text-[#0D2842]">Guard Check-Ins Are Cached</p>
            <p className="m-0 mt-1 text-xs leading-relaxed text-[#B4500A] font-medium">
              Visitor registrations and check-outs are stored locally and sync automatically once
              connectivity returns.
            </p>
          </div>

          <Button
            className="h-12 w-full rounded-lg bg-[#0D2842] text-white text-sm font-semibold border-0 border-b-4 border-b-[#F68220] hover:bg-[#0A7BA7] transition-colors cursor-pointer"
            onClick={handleReload}
          >
            {online ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin text-[#F68220]" />
                Reloading...
              </>
            ) : (
              <>
                <RefreshCw className="mr-2 h-4 w-4 text-[#F68220]" />
                Retry Connection
              </>
            )}
          </Button>

          <p className="m-0 text-center text-xs font-medium text-[#4A5B70]" aria-live="polite">
            {online ? "Connection restored. Reloading..." : "Waiting for network connection..."}
          </p>
        </div>
      </div>
    </div>
  );
}