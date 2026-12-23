import { notFound } from "next/navigation";
import { LogOut } from "lucide-react";
import QRCode from "qrcode";
import { PublicPage } from "@/components/PublicPage";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { verifyVisitorPassToken } from "@/lib/visitor-pass";
import { ExitForm } from "./ExitForm";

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
    <PublicPage
      icon={<LogOut aria-hidden="true" />}
      eyebrow={companyName}
      title={isCheckedOut ? "You are checked out" : "Exit pass"}
      description={visitor.name}
    >
      {isCheckedOut ? (
        <p className="m-0 text-center text-sm leading-relaxed text-[#4A5B70]">
          This visit is closed, so the pass can no longer be used.
        </p>
      ) : (
        <>
          <div className="mx-auto w-fit rounded-xl border border-[#DCE2EA] bg-white p-3">
            {/* eslint-disable-next-line @next/next/no-img-element -- data URL drawn on the server; nothing to optimise */}
            <img src={qrCode} alt="Exit pass QR code" width={220} height={220} />
          </div>
          <p className="m-0 text-center text-sm leading-relaxed text-[#4A5B70]">
            Show this code to the guard, or check yourself out below as you leave.
          </p>
          <ExitForm token={token} />
        </>
      )}
    </PublicPage>
  );
}
