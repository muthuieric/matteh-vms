import { createClient } from "@supabase/supabase-js";
import { verifyVisitorPassToken } from "@/lib/visitor-pass";
import { decryptField } from "@/lib/crypto-fields";
import { CheckCircle2, Clock, LogOut, AlertOctagon, ShieldCheck } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function VisitorPassPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const visitorId = verifyVisitorPassToken(token);

  if (!visitorId) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#0D2842] p-4">
        <div className="max-w-md w-full rounded-[16px] border border-white/15 border-t-4 border-t-[#F68220] bg-[#102A47] text-white p-8 text-center">
          <div className="w-16 h-16 rounded-full bg-[#FFF4EB]/10 border border-[#F68220]/40 flex items-center justify-center mx-auto mb-4">
            <AlertOctagon className="w-8 h-8 text-[#F68220]" />
          </div>
          <p className="m-0 text-[10px] font-semibold tracking-[0.14em] text-[#F68220] uppercase">
            VERIFICATION FAILED
          </p>
          <h1 className="m-0 mt-1 text-2xl font-bold text-white">Invalid Pass</h1>
          <p className="m-0 mt-2 text-sm text-[#C9D3DF] leading-relaxed">
            This visitor pass is invalid or has been tampered with.
          </p>
        </div>
      </div>
    );
  }

  const supabaseAdmin = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );

  const { data: visitor } = await supabaseAdmin
    .from("visitors")
    .select("*")
    .eq("id", visitorId)
    .single();

  if (!visitor) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#0D2842] p-4">
        <div className="max-w-md w-full rounded-[16px] border border-white/15 border-t-4 border-t-[#F68220] bg-[#102A47] text-white p-8 text-center">
          <div className="w-16 h-16 rounded-full bg-[#FFF4EB]/10 border border-[#F68220]/40 flex items-center justify-center mx-auto mb-4">
            <AlertOctagon className="w-8 h-8 text-[#F68220]" />
          </div>
          <p className="m-0 text-[10px] font-semibold tracking-[0.14em] text-[#F68220] uppercase">
            RECORD MISSING
          </p>
          <h1 className="m-0 mt-1 text-2xl font-bold text-white">Pass Not Found</h1>
          <p className="m-0 mt-2 text-sm text-[#C9D3DF] leading-relaxed">
            No active visitor record was found for this pass token.
          </p>
        </div>
      </div>
    );
  }

  const status = visitor.status;
  const statusConfig: Record<
    string,
    {
      label: string;
      eyebrow: string;
      topBar: string;
      badgeBg: string;
      badgeBorder: string;
      iconColor: string;
      icon: typeof Clock;
    }
  > = {
    pending: {
      label: "Pending Approval",
      eyebrow: "AWAITING HOST",
      topBar: "bg-[#F68220]",
      badgeBg: "bg-[#FFF4EB]",
      badgeBorder: "border-[#F68220]/35",
      iconColor: "text-[#F68220]",
      icon: Clock,
    },
    pre_registered: {
      label: "Pre-Registered",
      eyebrow: "SCHEDULED VISIT",
      topBar: "bg-[#0A7BA7]",
      badgeBg: "bg-[#E6F4F9]",
      badgeBorder: "border-[#0A7BA7]/35",
      iconColor: "text-[#0A6A90]",
      icon: Clock,
    },
    checked_in: {
      label: "Checked In",
      eyebrow: "ACTIVE ON PREMISES",
      topBar: "bg-[#0A6A90]",
      badgeBg: "bg-[#E6F4F9]",
      badgeBorder: "border-[#0A7BA7]/35",
      iconColor: "text-[#0A6A90]",
      icon: CheckCircle2,
    },
    checked_out: {
      label: "Checked Out",
      eyebrow: "VISIT COMPLETED",
      topBar: "bg-[#C3CCD8]",
      badgeBg: "bg-[#E8EEF4]",
      badgeBorder: "border-[#C3CCD8]",
      iconColor: "text-[#4A5B70]",
      icon: LogOut,
    },
    auto_checked_out: {
      label: "Auto Checked Out",
      eyebrow: "SESSION CLOSED",
      topBar: "bg-[#C3CCD8]",
      badgeBg: "bg-[#E8EEF4]",
      badgeBorder: "border-[#C3CCD8]",
      iconColor: "text-[#4A5B70]",
      icon: LogOut,
    },
    denied: {
      label: "Entry Denied",
      eyebrow: "ACCESS RESTRICTED",
      topBar: "bg-[#B4500A]",
      badgeBg: "bg-[#FFF4EB]",
      badgeBorder: "border-[#B4500A]/40",
      iconColor: "text-[#B4500A]",
      icon: AlertOctagon,
    },
  };

  const cfg = statusConfig[status] || statusConfig.pending;
  const StatusIcon = cfg.icon;

  const phone = visitor.phone_encrypted
    ? decryptField(visitor.phone_encrypted)
    : visitor.phone;

  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-[#0D2842] p-4 relative overflow-hidden">
      <div
        className="pointer-events-none absolute right-0 bottom-0 w-0 h-0 border-solid border-transparent border-[#0A7BA7]/25"
        style={{ borderWidth: "0 0 220px 220px" }}
        aria-hidden="true"
      />

      <div className="max-w-md w-full relative z-10 overflow-hidden rounded-[16px] border border-white/15 bg-[#FFFFFF] text-[#26384D]">
        <div className={`w-full h-2.5 ${cfg.topBar}`} />

        <div className="text-center px-6 pt-7 pb-5 border-b border-[#DCE2EA] bg-[#F8FAFC]">
          <div
            className={`mx-auto w-14 h-14 rounded-2xl flex items-center justify-center mb-3.5 border ${cfg.badgeBg} ${cfg.badgeBorder}`}
          >
            <StatusIcon className={`w-7 h-7 ${cfg.iconColor}`} />
          </div>
          <p className="m-0 text-[10px] font-semibold tracking-[0.14em] text-[#0A6A90] uppercase">
            {cfg.eyebrow}
          </p>
          <h1 className="m-0 mt-1 text-2xl font-bold text-[#0D2842] tracking-tight">
            {cfg.label}
          </h1>
        </div>

        <div className="p-6 space-y-5">
          <div className="bg-[#F5F7FA] rounded-xl border border-[#DCE2EA] p-4 space-y-3">
            <div className="flex justify-between items-center text-sm gap-4">
              <span className="text-[#4A5B70] font-medium">Name</span>
              <span className="font-bold text-[#0D2842] text-right">{visitor.name}</span>
            </div>

            {phone && (
              <div className="flex justify-between items-center text-sm gap-4">
                <span className="text-[#4A5B70] font-medium">Phone</span>
                <span className="font-semibold text-[#0D2842] font-mono text-right">{phone}</span>
              </div>
            )}

            {visitor.host_name && (
              <div className="flex justify-between items-center text-sm gap-4">
                <span className="text-[#4A5B70] font-medium">Host</span>
                <span className="font-semibold text-[#0D2842] text-right">
                  {visitor.host_name}
                </span>
              </div>
            )}

            {visitor.purpose && (
              <div className="flex justify-between items-center text-sm gap-4">
                <span className="text-[#4A5B70] font-medium">Purpose</span>
                <span className="font-semibold text-[#0D2842] text-right">{visitor.purpose}</span>
              </div>
            )}
          </div>

          {visitor.pass_code && (
            <div className="rounded-xl bg-[#0D2842] text-white p-4 border-b-4 border-b-[#F68220] flex items-center justify-between gap-4">
              <div>
                <p className="m-0 text-[10px] font-semibold tracking-[0.14em] text-[#F68220] uppercase">
                  ACCESS PASS CODE
                </p>
                <p className="m-0 text-xs text-[#C9D3DF] mt-0.5">Present at reception gate</p>
              </div>
              <span className="font-mono font-bold text-xl tracking-[0.2em] text-white">
                {visitor.pass_code}
              </span>
            </div>
          )}

          <p className="m-0 text-xs text-center text-[#4A5B70] font-medium">
            Show this pass at reception for entry and exit verification.
          </p>
        </div>
      </div>

      <p className="relative z-10 text-[#C9D3DF] text-[11px] font-semibold uppercase tracking-[0.14em] mt-6 flex items-center gap-2">
        <ShieldCheck className="w-4 h-4 text-[#F68220]" /> Matteh VMS Digital Credential
      </p>
    </div>
  );
}