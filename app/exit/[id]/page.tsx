import { notFound } from "next/navigation";
import QRCode from "qrcode";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { verifyVisitorPassToken } from "@/lib/visitor-pass";

export default async function ExitPassPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id: token } = await params;

  const visitorId = verifyVisitorPassToken(token);
  if (!visitorId) {
    notFound();
  }

  const supabaseAdmin = getSupabaseAdmin();

  const { data: visitor, error } = await supabaseAdmin
    .from("visitors")
    .select("id, name, status, company_id, checked_in_at")
    .eq("id", visitorId)
    .single();

  if (error || !visitor) {
    notFound();
  }

  const isCheckedOut = visitor.status === "checked_out" || visitor.status === "auto_checked_out";

  const { data: company } = await supabaseAdmin
    .from("companies")
    .select("name")
    .eq("id", visitor.company_id)
    .single();

  const companyName = company?.name || "Building Security";

  // Drawn here because the pass is a credential and must not go to another service.
  const qrCode = isCheckedOut ? "" : await QRCode.toDataURL(token, { width: 250, margin: 1 });

  return (
    <div className="min-h-screen bg-[#0D2842] flex flex-col items-center justify-center p-4 relative overflow-hidden">
      <div
        className="pointer-events-none absolute right-0 bottom-0 w-0 h-0 border-solid border-transparent border-[#0A7BA7]/25"
        style={{ borderWidth: "0 0 220px 220px" }}
        aria-hidden="true"
      />

      <div className="w-full max-w-sm relative z-10 overflow-hidden rounded-[16px] border border-white/15 bg-[#FFFFFF] text-[#26384D]">
        <div
          className={`w-full h-2.5 ${isCheckedOut ? "bg-[#C3CCD8]" : "bg-[#F68220]"}`}
        />

        <div className="text-center px-6 pt-7 pb-5 border-b border-[#DCE2EA] bg-[#F8FAFC]">
          <div
            className={`mx-auto w-12 h-12 rounded-xl flex items-center justify-center mb-3.5 border ${
              isCheckedOut
                ? "bg-[#E8EEF4] border-[#C3CCD8] text-[#4A5B70]"
                : "bg-[#0D2842] border-[#0D2842] text-[#F68220]"
            }`}
          >
            <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 12l2 2 4-4"/><circle cx="12" cy="12" r="10"/></svg>
          </div>
          <p className="m-0 uppercase tracking-[0.14em] font-semibold text-[11px] text-[#0A6A90]">
            {companyName}
          </p>
          <h1 className="m-0 mt-1 text-2xl font-bold text-[#0D2842] tracking-tight">
            Digital Exit Pass
          </h1>
        </div>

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
                <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14"/><path d="M12 5l7 7-7 7"/></svg>
              </div>
              <h2 className="m-0 font-bold text-lg text-[#0D2842]">Checked Out</h2>
              <p className="m-0 mt-1 text-[#4A5B70] text-xs font-medium text-center max-w-[220px] leading-relaxed">
                This pass has already been used to exit the building.
              </p>
            </div>
          ) : (
            <form action="/api/exit/confirm" method="POST" className="w-full space-y-4">
              <input type="hidden" name="token" value={token} />

              <div className="p-4 bg-[#FFFFFF] border-2 border-[#DCE2EA] rounded-2xl flex items-center justify-center">
                {/* eslint-disable-next-line @next/next/no-img-element -- data URL drawn on the server; nothing to optimise */}
                <img src={qrCode} alt="Exit pass QR code" width={220} height={220} />
              </div>

              <div className="bg-[#E6F4F9] border border-[#0A7BA7]/30 rounded-xl p-3.5 w-full flex items-start gap-3">
                <div className="bg-[#0A6A90] text-white rounded-full w-5 h-5 flex items-center justify-center shrink-0 mt-0.5">
                  <span className="font-bold text-[11px]">i</span>
                </div>
                <p className="m-0 text-xs text-[#0D2842] font-medium leading-relaxed">
                  Present this QR code to the security guard or automated gate scanner when exiting
                  the premises.
                </p>
              </div>

              <button
                type="submit"
                className="w-full bg-[#0D2842] text-white py-3 rounded-xl font-semibold hover:bg-[#0A1F31] transition"
              >
                Confirm Exit
              </button>
            </form>
          )}
        </div>
      </div>

      <p className="relative z-10 text-[#C9D3DF] text-[11px] font-semibold uppercase tracking-[0.14em] mt-6 flex items-center gap-2">
        <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
        Matteh VMS Secure Entry
      </p>
    </div>
  );
}
