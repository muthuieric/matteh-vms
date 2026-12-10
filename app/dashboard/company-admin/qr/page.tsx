"use client";

import { useState, useMemo } from "react";
import { CheckCircle2, Copy, Printer, QrCode, LogOut, Loader2, ShieldAlert } from "lucide-react";
import { copyTextToClipboard } from "@/lib/clipboard";
import { PageHeader } from "@/components/PageHeader";
import { useCompanyProfile } from "@/hooks/useCompanyProfile";
import { useToast } from "@/components/ui/toast";

export default function QRCodeGenerator() {
  const { toast } = useToast();
  const { companyId, company, loading } = useCompanyProfile();

  const [copiedGate, setCopiedGate] = useState(false);
  const [copiedCheckout, setCopiedCheckout] = useState(false);

  const baseUrl = typeof window !== "undefined" ? window.location.origin : "";
  const gateUrl = useMemo(() => (companyId ? `${baseUrl}/${companyId}/gate` : ""), [companyId, baseUrl]);
  const checkoutUrl = useMemo(() => (companyId ? `${baseUrl}/${companyId}/checkout` : ""), [companyId, baseUrl]);

  const handleCopyGate = async () => {
    const success = await copyTextToClipboard(gateUrl);
    setCopiedGate(success);
    setTimeout(() => setCopiedGate(false), 2000);
    toast({
      type: success ? "success" : "error",
      title: success ? "Gate link copied" : "Copy failed",
      description: success
        ? "The entry gate link is on your clipboard."
        : "Unable to copy the link. Please try again.",
    });
  };

  const handleCopyCheckout = async () => {
    const success = await copyTextToClipboard(checkoutUrl);
    setCopiedCheckout(success);
    setTimeout(() => setCopiedCheckout(false), 2000);
    toast({
      type: success ? "success" : "error",
      title: success ? "Checkout link copied" : "Copy failed",
      description: success
        ? "The exit gate link is on your clipboard."
        : "Unable to copy the link. Please try again.",
    });
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F5F7FA] p-6 flex flex-col items-center justify-center text-[#4A5B70]">
        <Loader2 className="w-8 h-8 animate-spin mb-3 text-[#0A6A90]" />
        <p className="m-0 font-medium text-sm">Generating your secure QR codes...</p>
      </div>
    );
  }

  if (!companyId) {
    return (
      <div className="min-h-screen bg-[#0D2842] p-6 flex items-center justify-center">
        <div className="bg-[#102A47] text-white p-8 rounded-[12px] border border-[#0A7BA7]/40 flex flex-col items-center max-w-md text-center shadow-2xl">
          <div className="w-12 h-12 rounded-lg bg-[#FFF4EB] text-[#B4500A] flex items-center justify-center mb-3">
            <ShieldAlert className="w-6 h-6 text-[#F68220]" />
          </div>
          <p className="text-[11px] font-semibold tracking-[0.14em] text-[#F68220] uppercase">
            Session Notice
          </p>
          <h2 className="font-bold text-lg text-white mt-1">Profile Error</h2>
          <p className="text-sm text-[#C9D3DF] mt-1.5">
            Could not verify your building assignment. Please try logging in again.
          </p>
        </div>
      </div>
    );
  }

  const gateQrCodeUrl = `https://api.qrserver.com/v1/create-qr-code/?size=500x500&margin=20&data=${encodeURIComponent(gateUrl)}`;
  const checkoutQrCodeUrl = `https://api.qrserver.com/v1/create-qr-code/?size=500x500&margin=20&data=${encodeURIComponent(checkoutUrl)}`;

  return (
    <div className="min-h-screen bg-[#F5F7FA] text-[#26384D] pb-16 overflow-x-hidden">
      <PageHeader
        sectionLabel="GATE QR & PASSES"
        title="Gate QR & Pass Codes"
        description="Print and display these posters at your building's entrance and exit points for contactless check-in and check-out."
        actions={
          <button
            type="button"
            onClick={() => handleCopyGate()}
            className="inline-flex items-center justify-center h-11 px-5 rounded-lg bg-[#0D2842] hover:bg-[#0A7BA7] text-white text-sm font-semibold border-0 border-b-4 border-b-[#F68220] transition-colors cursor-pointer self-start sm:self-auto shrink-0"
          >
            <Printer className="mr-2 h-4 w-4 text-[#F68220]" /> Print Posters
          </button>
        }
      />
      <main className="max-w-5xl w-full mx-auto px-6 sm:px-8 py-8">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 lg:gap-8">
          {/* --- ENTRY POSTER --- */}
          <div className="space-y-4">
            <div className="print-poster-container bg-[#FFFFFF] border border-[#DCE2EA] border-t-4 border-t-[#0A6A90] rounded-[12px] overflow-hidden">
              {/* Top Navy Banner Strip inside Poster */}
              <div className="bg-[#0D2842] px-6 py-4 print:py-7 border-b-4 border-b-[#0A6A90] flex items-center justify-center gap-2.5">
                <span className="px-2 py-0.5 rounded border border-white/25 bg-white/10 text-[10px] print:text-sm font-semibold tracking-[0.14em] text-[#F68220] uppercase">
                  MATTEH VMS
                </span>
                <span className="text-[11px] print:text-sm font-semibold tracking-[0.14em] text-[#B8C4D2] uppercase">
                  ENTRY GATE
                </span>
              </div>

              <div className="text-center pb-0 pt-6 print:pt-12 px-6">
                <div className="w-12 h-12 bg-[#E8EEF4] border border-[#DCE2EA] rounded-xl flex items-center justify-center mx-auto mb-3 hide-on-print">
                  <QrCode className="w-6 h-6 text-[#0A6A90]" />
                </div>
                <h2 className="m-0 text-2xl print:text-5xl font-black tracking-tight uppercase text-[#0D2842]">
                  Visitor Check-In
                </h2>
                <p className="m-0 text-xs print:text-xl text-[#4A5B70] mt-2 print:mt-4 font-medium max-w-[290px] print:max-w-md mx-auto leading-relaxed">
                  Scan this code with your phone camera to register before entering.
                </p>
              </div>

              <div className="flex flex-col items-center space-y-5 print:space-y-10 pt-5 print:pt-10 pb-7 print:pb-16 px-6">
                <div className="p-3 print:p-5 bg-[#FFFFFF] border-4 print:border-8 border-[#E8EEF4] rounded-2xl print:rounded-3xl inline-block">
                  <img
                    src={gateQrCodeUrl}
                    alt="Gate Check-in QR"
                    className="w-40 h-40 print:w-72 print:h-72 object-contain rounded-lg print:rounded-xl"
                  />
                </div>

                <div className="w-full max-w-[260px] print:max-w-sm space-y-2.5 print:space-y-4 text-left bg-[#F8FAFC] p-4 print:p-6 rounded-xl print:rounded-2xl border border-[#DCE2EA]">
                  <div className="flex items-center gap-2.5 print:gap-3.5">
                    <span className="flex items-center justify-center w-5 h-5 print:w-7 print:h-7 rounded-full bg-[#0D2842] text-white font-bold text-[10px] print:text-xs shrink-0">
                      1
                    </span>
                    <p className="m-0 text-[11px] print:text-sm font-bold text-[#0D2842] uppercase tracking-wide">
                      Scan with Camera
                    </p>
                  </div>
                  <div className="flex items-center gap-2.5 print:gap-3.5">
                    <span className="flex items-center justify-center w-5 h-5 rounded-full bg-[#0D2842] text-white font-bold text-[10px] print:text-xs shrink-0">
                      2
                    </span>
                    <p className="m-0 text-[11px] print:text-sm font-bold text-[#0D2842] uppercase tracking-wide">
                      Enter Your Details
                    </p>
                  </div>
                  <div className="flex items-center gap-2.5 print:gap-3.5">
                    <span className="flex items-center justify-center w-5 h-5 rounded-full bg-[#0A6A90] text-white font-bold text-[10px] print:text-xs shrink-0">
                      3
                    </span>
                    <p className="m-0 text-[11px] print:text-sm font-bold text-[#0D2842] uppercase tracking-wide">
                      Show Screen to Guard
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Direct Entry Link Card */}
            <div className="hide-on-print bg-[#FFFFFF] border border-[#DCE2EA] border-t-4 border-t-[#0A6A90] rounded-[12px] p-4">
              <p className="m-0 mb-2 text-[11px] font-semibold tracking-[0.14em] text-[#0A6A90] uppercase">
                DIRECT ENTRY LINK
              </p>
              <div className="flex gap-2">
                <input
                  value={gateUrl}
                  readOnly
                  className="flex-1 min-w-0 h-10 px-3 rounded-lg border border-[#C3CCD8] bg-[#F8FAFC] font-mono text-xs text-[#4A5B70] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => handleCopyGate()}
                  className={`inline-flex items-center justify-center h-10 px-3.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer shrink-0 ${
                    copiedGate
                      ? "bg-[#0A6A90] text-white"
                      : "bg-[#0D2842] hover:bg-[#0A7BA7] text-white border-0 border-b-4 border-b-[#F68220]"
                  }`}
                  title="Copy Direct Entry Link"
                >
                  {copiedGate ? (
                    <>
                      <CheckCircle2 className="h-4 w-4 mr-1.5" /> Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-4 w-4 mr-1.5 text-[#F68220]" /> Copy
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>

          {/* --- EXIT POSTER --- */}
          <div className="space-y-4">
            <div className="print-poster-container bg-[#FFFFFF] border border-[#DCE2EA] border-t-4 border-t-[#0A6A90] rounded-[12px] overflow-hidden">
              {/* Top Navy Banner Strip inside Poster */}
              <div className="bg-[#0D2842] px-6 py-4 print:py-7 border-b-4 border-b-[#F68220] flex items-center justify-center gap-2.5">
                <span className="px-2 py-0.5 rounded border border-white/25 bg-white/10 text-[10px] print:text-sm font-semibold tracking-[0.14em] text-[#F68220] uppercase">
                  MATTEH VMS
                </span>
                <span className="text-[11px] print:text-sm font-semibold tracking-[0.14em] text-[#B8C4D2] uppercase">
                  EXIT GATE
                </span>
              </div>

              <div className="text-center pb-0 pt-6 print:pt-12 px-6">
                <div className="w-12 h-12 bg-[#FFF4EB] border border-[#F68220]/30 rounded-xl flex items-center justify-center mx-auto mb-3 hide-on-print">
                  <LogOut className="w-6 h-6 text-[#B4500A]" />
                </div>
                <h2 className="m-0 text-2xl print:text-5xl font-black tracking-tight uppercase text-[#0D2842]">
                  Fast-Track Exit
                </h2>
                <p className="m-0 text-xs print:text-xl text-[#4A5B70] mt-2 print:mt-4 font-medium max-w-[290px] print:max-w-md mx-auto leading-relaxed">
                  Scan this code to securely check out using your SMS exit PIN.
                </p>
              </div>

              <div className="flex flex-col items-center space-y-5 print:space-y-10 pt-5 print:pt-10 pb-7 print:pb-16 px-6">
                <div className="p-3 print:p-5 bg-[#FFFFFF] border-4 print:border-8 border-[#FFF4EB] rounded-2xl print:rounded-3xl inline-block">
                  <img
                    src={checkoutQrCodeUrl}
                    alt="Gate Checkout QR"
                    className="w-40 h-40 print:w-72 print:h-72 object-contain rounded-lg print:rounded-xl"
                  />
                </div>

                <div className="w-full max-w-[260px] print:max-w-sm space-y-2.5 print:space-y-4 text-left bg-[#F8FAFC] p-4 print:p-6 rounded-xl print:rounded-2xl border border-[#DCE2EA]">
                  <div className="flex items-center gap-2.5 print:gap-3.5">
                    <span className="flex items-center justify-center w-5 h-5 print:w-7 print:h-7 rounded-full bg-[#0D2842] text-white font-bold text-[10px] print:text-xs shrink-0">
                      1
                    </span>
                    <p className="m-0 text-[11px] print:text-sm font-bold text-[#0D2842] uppercase tracking-wide">
                      Scan with Camera
                    </p>
                  </div>
                  <div className="flex items-center gap-2.5 print:gap-3.5">
                    <span className="flex items-center justify-center w-5 h-5 rounded-full bg-[#0D2842] text-white font-bold text-[10px] print:text-xs shrink-0">
                      2
                    </span>
                    <p className="m-0 text-[11px] print:text-sm font-bold text-[#0D2842] uppercase tracking-wide">
                      Enter SMS OTP
                    </p>
                  </div>
                  <div className="flex items-center gap-2.5 print:gap-3.5">
                    <span className="flex items-center justify-center w-5 h-5 rounded-full bg-[#F68220] text-[#0D2842] font-bold text-[10px] print:text-xs shrink-0">
                      3
                    </span>
                    <p className="m-0 text-[11px] print:text-sm font-bold text-[#0D2842] uppercase tracking-wide">
                      Exit Securely
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Direct Checkout Link Card */}
            <div className="hide-on-print bg-[#FFFFFF] border border-[#DCE2EA] border-t-4 border-t-[#0A6A90] rounded-[12px] p-4">
              <p className="m-0 mb-2 text-[11px] font-semibold tracking-[0.14em] text-[#B4500A] uppercase">
                DIRECT CHECKOUT LINK
              </p>
              <div className="flex gap-2">
                <input
                  value={checkoutUrl}
                  readOnly
                  className="flex-1 min-w-0 h-10 px-3 rounded-lg border border-[#C3CCD8] bg-[#F8FAFC] font-mono text-xs text-[#4A5B70] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => handleCopyCheckout()}
                  className={`inline-flex items-center justify-center h-10 px-3.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer shrink-0 ${
                    copiedCheckout
                      ? "bg-[#0A6A90] text-white"
                      : "bg-[#0D2842] hover:bg-[#0A7BA7] text-white border-0 border-b-4 border-b-[#F68220]"
                  }`}
                  title="Copy Direct Checkout Link"
                >
                  {copiedCheckout ? (
                    <>
                      <CheckCircle2 className="h-4 w-4 mr-1.5" /> Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-4 w-4 mr-1.5 text-[#F68220]" /> Copy
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
