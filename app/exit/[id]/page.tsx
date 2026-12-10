"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Image from "next/image";
import { supabase } from "@/lib/supabase";
import { Loader2, AlertOctagon, CheckCircle2, ShieldCheck, DoorOpen } from "lucide-react";

type Visitor = {
  id: string;
  name: string;
  status: "pending" | "checked_in" | "checked_out" | "auto_checked_out";
  company_id: string;
};

export default function ExitPassPage() {
  const params = useParams();
  const visitorId = params.id as string;

  const [loading, setLoading] = useState(true);
  const [visitor, setVisitor] = useState<Visitor | null>(null);
  const [companyName, setCompanyName] = useState<string>("Building Security");

  useEffect(() => {
    const fetchVisitorPass = async () => {
      if (!visitorId) return;

      const { data: visitorData, error } = await supabase
        .from("visitors")
        .select("id, name, status, company_id")
        .eq("id", visitorId)
        .single();

      if (error || !visitorData) {
        console.error("Error fetching visitor:", error);
        setLoading(false);
        return;
      }

      setVisitor(visitorData);

      const { data: companyData } = await supabase
        .from("companies")
        .select("name")
        .eq("id", visitorData.company_id)
        .single();

      if (companyData) {
        setCompanyName(companyData.name);
      }

      setLoading(false);
    };

    fetchVisitorPass();
  }, [visitorId]);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#0D2842] flex items-center justify-center p-4">
        <div className="flex flex-col items-center">
          <Loader2 className="w-10 h-10 animate-spin text-[#F68220] mb-4" />
          <p className="m-0 text-[#C9D3DF] font-semibold tracking-[0.14em] uppercase text-xs">
            Loading Secure Pass...
          </p>
        </div>
      </div>
    );
  }

  if (!visitor) {
    return (
      <div className="min-h-screen bg-[#0D2842] flex items-center justify-center p-4">
        <div className="max-w-md w-full rounded-[16px] border border-white/15 border-t-4 border-t-[#F68220] bg-[#102A47] text-white p-8 text-center">
          <div className="w-16 h-16 rounded-full bg-[#FFF4EB]/10 border border-[#F68220]/40 flex items-center justify-center mx-auto mb-4">
            <AlertOctagon className="w-8 h-8 text-[#F68220]" />
          </div>
          <p className="m-0 text-[10px] font-semibold tracking-[0.14em] text-[#F68220] uppercase">
            INVALID CREDENTIAL
          </p>
          <h1 className="m-0 mt-1 text-2xl font-bold text-white">Pass Not Found</h1>
          <p className="m-0 mt-2 text-sm text-[#C9D3DF] leading-relaxed">
            We couldn&apos;t find a valid exit pass for this link. The pass may have expired or the
            link is broken.
          </p>
        </div>
      </div>
    );
  }

  const isCheckedOut = visitor.status === "checked_out" || visitor.status === "auto_checked_out";

  return (
    <div className="min-h-screen bg-[#0D2842] flex flex-col items-center justify-center p-4 relative overflow-hidden">
      {/* Subtle geometric accent */}
      <div
        className="pointer-events-none absolute right-0 bottom-0 w-0 h-0 border-solid border-transparent border-[#0A7BA7]/25"
        style={{ borderWidth: "0 0 220px 220px" }}
        aria-hidden="true"
      />

      <div className="w-full max-w-sm relative z-10 overflow-hidden rounded-[16px] border border-white/15 bg-[#FFFFFF] text-[#26384D]">
        {/* Top status bar */}
        <div
          className={`w-full h-2.5 ${isCheckedOut ? "bg-[#C3CCD8]" : "bg-[#F68220]"}`}
        />

        {/* Pass Header */}
        <div className="text-center px-6 pt-7 pb-5 border-b border-[#DCE2EA] bg-[#F8FAFC]">
          <div
            className={`mx-auto w-12 h-12 rounded-xl flex items-center justify-center mb-3.5 border ${
              isCheckedOut
                ? "bg-[#E8EEF4] border-[#C3CCD8] text-[#4A5B70]"
                : "bg-[#0D2842] border-[#0D2842] text-[#F68220]"
            }`}
          >
            <ShieldCheck className="w-6 h-6" />
          </div>
          <p className="m-0 uppercase tracking-[0.14em] font-semibold text-[11px] text-[#0A6A90]">
            {companyName}
          </p>
          <h1 className="m-0 mt-1 text-2xl font-bold text-[#0D2842] tracking-tight">
            Digital Exit Pass
          </h1>
        </div>

        {/* Pass Body */}
        <div className="flex flex-col items-center p-6 space-y-5">
          <div className="text-center w-full rounded-xl bg-[#F5F7FA] border border-[#DCE2EA] px-4 py-3">
            <p className="m-0 text-[10px] font-semibold text-[#4A5B70] uppercase tracking-[0.14em]">
              Visitor Name
            </p>
            <p className="m-0 mt-1 text-lg font-bold text-[#0D2842]">{visitor.name}</p>
          </div>

          {isCheckedOut ? (
            <div className="w-full py-10 px-4 flex flex-col items-center justify-center bg-[#F8FAFC] rounded-xl border-2 border-dashed border-[#C3CCD8]">
              <div className="w-14 h-14 bg-[#E8EEF4] rounded-full flex items-center justify-center mb-3.5">
                <DoorOpen className="w-7 h-7 text-[#4A5B70]" />
              </div>
              <h2 className="m-0 font-bold text-lg text-[#0D2842]">Checked Out</h2>
              <p className="m-0 mt-1 text-[#4A5B70] text-xs font-medium text-center max-w-[220px] leading-relaxed">
                This pass has already been used to exit the building.
              </p>
            </div>
          ) : (
            <div className="w-full space-y-4">
              {/* QR Code Container */}
              <div className="p-4 bg-[#FFFFFF] border-2 border-[#DCE2EA] rounded-2xl flex items-center justify-center">
                <Image
                  src={`https://api.qrserver.com/v1/create-qr-code/?size=250x250&data=${visitor.id}`}
                  alt="Exit Pass QR Code"
                  width={220}
                  height={220}
                  className="rounded-lg"
                  unoptimized
                />
              </div>

              {/* Instruction Callout */}
              <div className="bg-[#E6F4F9] border border-[#0A7BA7]/30 rounded-xl p-3.5 w-full flex items-start gap-3">
                <div className="bg-[#0A6A90] text-white rounded-full w-5 h-5 flex items-center justify-center shrink-0 mt-0.5">
                  <span className="font-bold text-[11px]">i</span>
                </div>
                <p className="m-0 text-xs text-[#0D2842] font-medium leading-relaxed">
                  Present this QR code to the security guard or automated gate scanner when exiting
                  the premises.
                </p>
              </div>
            </div>
          )}
        </div>
      </div>

      <p className="relative z-10 text-[#C9D3DF] text-[11px] font-semibold uppercase tracking-[0.14em] mt-6 flex items-center gap-2">
        <CheckCircle2 className="w-4 h-4 text-[#F68220]" /> Matteh VMS Secure Entry
      </p>
    </div>
  );
}