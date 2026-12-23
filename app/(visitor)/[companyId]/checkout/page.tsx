"use client";

import { useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import { VisitorClient } from "@/lib/visitor-client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Loader2, AlertOctagon, CheckCircle2, LogOut, KeyRound } from "lucide-react";

type CheckoutVisitor = { name: string; checkedInAt: string | null };

export default function PublicGateCheckOut() {
  const params = useParams();
  const companyId = params.companyId as string;

  const client = useMemo(() => new VisitorClient(companyId), [companyId]);

  const [loading, setLoading] = useState(true);
  const [companyName, setCompanyName] = useState("");
  const [accessDenied, setAccessDenied] = useState(false);

  const [otp, setOtp] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [visitorDetails, setVisitorDetails] = useState<CheckoutVisitor | null>(null);
  const [checkedOutName, setCheckedOutName] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    client
      .loadConfig()
      .then((config) => active && setCompanyName(config.rules.name))
      .catch(() => active && setAccessDenied(true))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [client]);

  const submitCode = async (action: "verify" | "checkout") => {
    setIsSubmitting(true);
    setErrorMsg(null);
    try {
      const result = await client.post<{ visitor: CheckoutVisitor }>(
        "/api/visitors/checkout",
        { code: otp, action },
        "Check-out failed. Please speak to the guard."
      );
      if (action === "verify") setVisitorDetails(result.visitor);
      else setCheckedOutName(result.visitor.name);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Check-out failed.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (otp.trim()) void submitCode("verify");
  };

  const handleCheckout = () => void submitCode("checkout");

  if (loading) {
    return (
      <div className="min-h-screen bg-[#0D2842] flex items-center justify-center p-4">
        <div className="flex flex-col items-center">
          <Loader2 className="w-10 h-10 animate-spin text-[#F68220] mb-4" />
          <p className="m-0 text-xs font-semibold uppercase tracking-[0.14em] text-[#C9D3DF]">
            Loading checkout portal...
          </p>
        </div>
      </div>
    );
  }

  if (accessDenied) {
    return (
      <div className="min-h-screen bg-[#0D2842] flex items-center justify-center p-4">
        <div className="max-w-md w-full rounded-[16px] border border-white/15 border-t-4 border-t-[#F68220] bg-[#102A47] text-white p-8 text-center">
          <div className="w-14 h-14 rounded-full bg-[#FFF4EB]/10 border border-[#F68220]/40 flex items-center justify-center mx-auto mb-4">
            <AlertOctagon className="w-7 h-7 text-[#F68220]" />
          </div>
          <p className="m-0 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#F68220]">
            GATE OFFLINE
          </p>
          <h1 className="m-0 mt-1 text-2xl font-bold text-white">System Unavailable</h1>
          <p className="m-0 mt-2 text-sm text-[#C9D3DF] leading-relaxed">
            This building&apos;s self-service system is currently offline. Please speak directly to
            the security guard at the gate to check out.
          </p>
        </div>
      </div>
    );
  }

  if (checkedOutName) {
    return (
      <div className="min-h-screen bg-[#0D2842] flex items-center justify-center p-4 py-8">
        <div className="max-w-md w-full rounded-[16px] border border-white/15 border-t-4 border-t-[#0A7BA7] bg-[#FFFFFF] text-[#26384D] text-center p-8">
          <div className="w-16 h-16 rounded-2xl bg-[#E6F4F9] border border-[#0A7BA7]/30 flex items-center justify-center mx-auto mb-5">
            <CheckCircle2 className="w-9 h-9 text-[#0A6A90]" />
          </div>
          <p className="m-0 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#0A6A90]">
            EXIT RECORDED
          </p>
          <h1 className="m-0 mt-1 text-2xl font-bold text-[#0D2842] tracking-tight">
            Goodbye, {checkedOutName.split(" ")[0]}!
          </h1>
          <p className="m-0 mt-2 text-sm text-[#4A5B70] font-medium leading-relaxed">
            You have successfully checked out of{" "}
            <strong className="text-[#0D2842]">{companyName}</strong>. Safe travels!
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#0D2842] p-4 py-8 flex items-center justify-center relative overflow-hidden">
      <div
        className="pointer-events-none absolute right-0 bottom-0 w-0 h-0 border-solid border-transparent border-[#0A7BA7]/25"
        style={{ borderWidth: "0 0 220px 220px" }}
        aria-hidden="true"
      />

      <div className="w-full max-w-md relative z-10 rounded-[16px] border border-white/15 bg-[#FFFFFF] text-[#26384D] overflow-hidden">
        <div className="h-2.5 w-full bg-[#F68220]" />

        <div className="text-center px-6 pt-7 pb-5 border-b border-[#DCE2EA] bg-[#F8FAFC]">
          <div className="mx-auto w-12 h-12 bg-[#0D2842] text-[#F68220] rounded-xl flex items-center justify-center mb-3.5">
            <LogOut className="w-6 h-6" />
          </div>
          <p className="m-0 uppercase tracking-[0.14em] font-semibold text-[11px] text-[#0A6A90]">
            {companyName}
          </p>
          <h1 className="m-0 mt-1 text-2xl font-bold text-[#0D2842] tracking-tight">
            Visitor Check-Out
          </h1>
          <p className="m-0 text-sm text-[#4A5B70] mt-1.5">
            Enter the gate code you received upon entry.
          </p>
        </div>

        <div className="p-6">
          {!visitorDetails ? (
            <form onSubmit={handleSearch} className="space-y-5">
              {errorMsg && (
                <div
                  role="alert"
                  className="p-3.5 bg-[#FFF4EB] text-[#B4500A] text-sm font-medium rounded-lg border border-[#F68220]/40 text-center"
                >
                  {errorMsg}
                </div>
              )}

              <div>
                <Label
                  htmlFor="gate-exit-code"
                  className="mb-2 block font-semibold text-[#0D2842] text-center text-sm"
                >
                  Your 6-Digit Visit Code <span className="text-[#B4500A]">*</span>
                </Label>
                <div className="relative">
                  <KeyRound className="absolute left-3.5 top-1/2 -translate-y-1/2 w-5 h-5 text-[#0A6A90]" />
                  <Input
                    id="gate-exit-code"
                    required
                    value={otp}
                    onChange={(e) => setOtp(e.target.value)}
                    placeholder="e.g. 849 205"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    className="h-14 pl-11 rounded-lg border-[#C3CCD8] bg-[#F8FAFC] text-[#0D2842] text-2xl font-mono tracking-[0.25em] text-center font-bold focus:bg-white"
                  />
                </div>
              </div>

              <Button
                type="submit"
                className="w-full h-12 text-base font-semibold rounded-lg bg-[#0D2842] hover:bg-[#0A7BA7] text-white border-0 border-b-4 border-b-[#F68220] transition-colors cursor-pointer"
                disabled={isSubmitting || !otp.trim()}
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="mr-2 h-5 w-5 animate-spin text-[#F68220]" /> Locating Visit...
                  </>
                ) : (
                  "Verify Code"
                )}
              </Button>
            </form>
          ) : (
            <div className="space-y-5">
              <div className="bg-[#F5F7FA] border border-[#DCE2EA] p-5 rounded-xl space-y-3">
                <div className="flex justify-between items-center border-b border-[#DCE2EA] pb-2.5 gap-3">
                  <span className="text-[#4A5B70] text-[11px] font-semibold uppercase tracking-[0.12em]">
                    Name
                  </span>
                  <span className="font-bold text-[#0D2842] text-sm">{visitorDetails.name}</span>
                </div>

                <div className="flex justify-between items-center pb-0.5 gap-3">
                  <span className="text-[#4A5B70] text-[11px] font-semibold uppercase tracking-[0.12em]">
                    Arrived At
                  </span>
                  <span className="font-bold font-mono text-[#0A6A90] text-sm">
                    {visitorDetails.checkedInAt
                      ? new Date(visitorDetails.checkedInAt).toLocaleTimeString([], {
                          hour: "2-digit",
                          minute: "2-digit",
                        })
                      : "N/A"}
                  </span>
                </div>
              </div>

              {errorMsg && (
                <div
                  role="alert"
                  className="p-3.5 bg-[#FFF4EB] text-[#B4500A] text-sm font-medium rounded-lg border border-[#F68220]/40 text-center"
                >
                  {errorMsg}
                </div>
              )}

              <div className="space-y-3">
                <Button
                  onClick={handleCheckout}
                  className="w-full h-12 text-base font-semibold rounded-lg bg-[#0D2842] hover:bg-[#0A7BA7] text-white border-0 border-b-4 border-b-[#F68220] transition-colors cursor-pointer"
                  disabled={isSubmitting}
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="animate-spin mr-2 h-5 w-5 text-[#F68220]" /> Processing...
                    </>
                  ) : (
                    "Confirm & Sign Out"
                  )}
                </Button>
                <Button
                  onClick={() => {
                    setVisitorDetails(null);
                    setOtp("");
                  }}
                  variant="outline"
                  className="w-full h-11 font-semibold rounded-lg border-[#C3CCD8] bg-[#FFFFFF] text-[#0D2842] hover:bg-[#E8EEF4] cursor-pointer"
                  disabled={isSubmitting}
                >
                  Not Me? Try Again
                </Button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}