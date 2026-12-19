"use client";

import { useState, Suspense } from "react";
import { useParams } from "next/navigation";
import Image from "next/image";
import { supabase } from "@/lib/supabase";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Loader2, CheckCircle2, UserCircle, Search, ShieldCheck, ArrowLeft } from "lucide-react";

function HostConfirmContent() {
  const params = useParams();
  const companyId = params.companyId as string;

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [otpInput, setOtpInput] = useState("");
  const [visitor, setVisitor] = useState<{
    name: string;
    id: string;
    company_id: string;
    photo_url?: string | null;
    phone?: string | null;
    purpose?: string | null;
  } | null>(null);

  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  const handleSearchVisitor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!otpInput || otpInput.trim().length < 4) return;

    setErrorMsg("");
    setIsLoading(true);

    const { data, error } = await supabase
      .from("visitors")
      .select("*")
      .eq("company_id", companyId)
      .eq("otp_code", otpInput.trim())
      .order("created_at", { ascending: false })
      .limit(1)
      .single();

    setIsLoading(false);

    if (error || !data) {
      setErrorMsg("No active visitor found with this OTP code.");
      return;
    }

    setVisitor(data);

    if (data.host_confirmed === true || data.status === "approved" || data.status === "visited") {
      setStep(3);
    } else {
      setStep(2);
    }
  };

  const handleConfirmVisit = async () => {
    setIsLoading(true);
    setErrorMsg("");

    try {
      if (!visitor) {
        setErrorMsg("No visitor selected.");
        setIsLoading(false);
        return;
      }
      const response = await fetch("/api/host-confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ visitorId: visitor.id, companyId }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Failed to confirm visitor.");
      }

      setStep(3);
    } catch (err) {
      console.error(err);
      setErrorMsg("Failed to confirm visit. Please try again.");
    } finally {
      setIsLoading(false);
    }
  };

  if (step === 3) {
    return (
      <div className="w-full max-w-md rounded-[16px] border border-white/15 border-t-4 border-t-[#0A7BA7] bg-[#FFFFFF] text-[#26384D] text-center p-8 relative z-10">
        <div className="w-16 h-16 rounded-2xl bg-[#E6F4F9] border border-[#0A7BA7]/30 flex items-center justify-center mx-auto mb-5">
          <CheckCircle2 className="w-9 h-9 text-[#0A6A90]" />
        </div>
        <p className="m-0 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#0A6A90]">
          HOST VERIFIED
        </p>
        <h1 className="m-0 mt-1 text-2xl font-bold text-[#0D2842] tracking-tight">
          Visit Confirmed!
        </h1>
        <p className="m-0 mt-2 text-sm text-[#4A5B70] font-medium leading-relaxed">
          You have successfully confirmed that{" "}
          <strong className="text-[#0D2842]">{visitor?.name || "this visitor"}</strong> visited
          you at the office. The system has been updated.
        </p>
        <Button
          variant="outline"
          className="mt-7 w-full h-11 rounded-lg border-[#C3CCD8] bg-[#FFFFFF] text-[#0D2842] hover:bg-[#E8EEF4] font-semibold cursor-pointer"
          onClick={() => {
            setOtpInput("");
            setVisitor(null);
            setStep(1);
          }}
        >
          Confirm Another Visitor
        </Button>
      </div>
    );
  }

  if (step === 2 && visitor) {
    return (
      <div className="w-full max-w-md rounded-[16px] border border-white/15 bg-[#FFFFFF] text-[#26384D] relative z-10 overflow-hidden">
        <div className="h-2.5 w-full bg-[#0A7BA7]" />

        <div className="text-center px-6 pt-7 pb-5 border-b border-[#DCE2EA] bg-[#F8FAFC]">
          <p className="m-0 uppercase tracking-[0.14em] font-semibold text-[11px] text-[#0A6A90]">
            Step 2: Review
          </p>
          <h1 className="m-0 mt-1 text-2xl font-bold text-[#0D2842] tracking-tight">
            Confirm Arrival
          </h1>
        </div>

        <div className="p-6">
          <div className="bg-[#F5F7FA] rounded-xl p-6 border border-[#DCE2EA] mb-5 flex flex-col items-center text-center">
            {visitor.photo_url ? (
              <Image
                src={visitor.photo_url}
                alt="Visitor"
                width={80}
                height={80}
                className="rounded-full object-cover border-2 border-[#0A7BA7] bg-white mb-4 h-20 w-20"
                unoptimized
              />
            ) : (
              <div className="w-20 h-20 rounded-full bg-[#FFFFFF] border border-[#DCE2EA] flex items-center justify-center mb-4">
                <UserCircle className="w-12 h-12 text-[#4A5B70]" />
              </div>
            )}
            <h2 className="m-0 text-xl font-bold text-[#0D2842]">{visitor.name}</h2>
            <p className="m-0 text-sm font-medium text-[#4A5B70] mt-1">
              Phone: <span className="font-mono text-[#0D2842]">{visitor.phone}</span>
            </p>
            <p className="m-0 text-sm text-[#4A5B70] mt-1">
              Purpose: <span className="text-[#26384D]">{visitor.purpose || "No stated purpose"}</span>
            </p>
          </div>

          {errorMsg && (
            <p className="m-0 text-sm text-[#B4500A] font-medium text-center bg-[#FFF4EB] border border-[#F68220]/40 p-3 rounded-lg mb-4">
              {errorMsg}
            </p>
          )}

          <div className="flex flex-col sm:flex-row gap-3">
            <Button
              type="button"
              variant="outline"
              className="sm:flex-1 h-12 rounded-lg font-semibold border-[#C3CCD8] bg-[#FFFFFF] text-[#0D2842] hover:bg-[#E8EEF4] cursor-pointer"
              onClick={() => setStep(1)}
              disabled={isLoading}
            >
              <ArrowLeft className="w-4 h-4 mr-2" /> Back
            </Button>
            <Button
              type="button"
              className="sm:flex-[1.4] h-12 text-sm sm:text-base font-semibold rounded-lg bg-[#0D2842] hover:bg-[#0A7BA7] text-white border-0 border-b-4 border-b-[#F68220] transition-colors cursor-pointer"
              onClick={handleConfirmVisit}
              disabled={isLoading}
            >
              {isLoading ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin text-[#F68220]" /> Updating...
                </>
              ) : (
                <>
                  <ShieldCheck className="mr-2 h-4 w-4 text-[#F68220]" /> Confirm Visitor Arrived
                </>
              )}
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full max-w-md rounded-[16px] border border-white/15 bg-[#FFFFFF] text-[#26384D] relative z-10 overflow-hidden">
      <div className="h-2.5 w-full bg-[#F68220]" />

      <div className="text-center px-6 pt-7 pb-5 border-b border-[#DCE2EA] bg-[#F8FAFC]">
        <p className="m-0 uppercase tracking-[0.14em] font-semibold text-[11px] text-[#0A6A90]">
          Host Portal
        </p>
        <h1 className="m-0 mt-1 text-2xl font-bold text-[#0D2842] tracking-tight">
          Lookup Visitor
        </h1>
        <p className="m-0 text-sm text-[#4A5B70] mt-1.5">
          Enter the gate code the visitor received via SMS to verify their identity.
        </p>
      </div>

      <div className="p-6">
        <form onSubmit={handleSearchVisitor} className="space-y-5">
          <div>
            <Label
              htmlFor="host-otp-code"
              className="mb-2 block font-semibold text-[#0D2842] text-center text-sm"
            >
              Visitor OTP Code <span className="text-[#B4500A]">*</span>
            </Label>
            <Input
              id="host-otp-code"
              required
              value={otpInput}
              onChange={(e) => setOtpInput(e.target.value)}
              placeholder="e.g. 123456"
              className="h-14 rounded-lg border-[#C3CCD8] text-center text-2xl font-mono tracking-[0.25em] font-bold bg-[#F8FAFC] text-[#0D2842] placeholder:text-[#4A5B70]/60 focus:bg-white"
            />
          </div>

          {errorMsg && (
            <p className="m-0 text-sm text-[#B4500A] font-medium text-center bg-[#FFF4EB] border border-[#F68220]/40 p-3 rounded-lg">
              {errorMsg}
            </p>
          )}

          <Button
            type="submit"
            className="w-full h-12 text-base font-semibold rounded-lg bg-[#0D2842] hover:bg-[#0A7BA7] text-white border-0 border-b-4 border-b-[#F68220] transition-colors cursor-pointer"
            disabled={isLoading || otpInput.length < 4}
          >
            {isLoading ? (
              <>
                <Loader2 className="mr-2 h-5 w-5 animate-spin text-[#F68220]" /> Searching...
              </>
            ) : (
              <>
                <Search className="mr-2 h-5 w-5 text-[#F68220]" /> Find Visitor
              </>
            )}
          </Button>
        </form>
      </div>
    </div>
  );
}

export default function HostConfirmWrapper() {
  return (
    <div className="min-h-screen bg-[#0D2842] p-4 py-8 flex items-center justify-center relative overflow-hidden">
      <div
        className="pointer-events-none absolute right-0 bottom-0 w-0 h-0 border-solid border-transparent border-[#0A7BA7]/25"
        style={{ borderWidth: "0 0 240px 240px" }}
        aria-hidden="true"
      />

      <Suspense
        fallback={
          <div className="flex flex-col items-center z-10">
            <Loader2 className="w-10 h-10 animate-spin text-[#F68220] mb-4" />
          </div>
        }
      >
        <HostConfirmContent />
      </Suspense>
    </div>
  );
}