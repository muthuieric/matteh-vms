import Link from "next/link";
import { AlertOctagon, CheckCircle2, Clock, LogOut } from "lucide-react";
import { PassQr } from "@/components/PassQr";
import { PublicPage } from "@/components/PublicPage";
import { actionButtonClass } from "@/components/ui/action-button";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { verifyVisitorPassToken } from "@/lib/visitor-pass";

export const dynamic = "force-dynamic";

const STATUS: Record<string, { title: string; next: string; icon: typeof Clock }> = {
  pending: {
    title: "Waiting for entry",
    next: "Show this QR code to the guard to be let in.",
    icon: Clock,
  },
  pre_registered: {
    title: "Visit booked",
    next: "Show this QR code to the guard on the day of your visit.",
    icon: Clock,
  },
  checked_in: {
    title: "You are checked in",
    next: "Check out when you leave the building.",
    icon: CheckCircle2,
  },
  checked_out: { title: "Checked out", next: "This visit is closed.", icon: LogOut },
  auto_checked_out: {
    title: "Checked out",
    next: "This visit was closed automatically.",
    icon: LogOut,
  },
  denied: {
    title: "Entry refused",
    next: "Speak to the guard or to your host.",
    icon: AlertOctagon,
  },
};

export default async function VisitorPassPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const visitorId = verifyVisitorPassToken(token);
  const { data: visitor } = visitorId
    ? await getSupabaseAdmin()
        .from("visitors")
        .select("name, status, host_name, purpose, visit_date")
        .eq("id", visitorId)
        .maybeSingle()
    : { data: null };

  if (!visitor) {
    return (
      <PublicPage
        icon={<AlertOctagon aria-hidden="true" />}
        title="This pass cannot be used"
        description={
          visitorId
            ? "The visit it belongs to was not found. Ask the guard to register you."
            : "The link is incomplete or has expired. Open it again from your SMS, or ask the guard to register you."
        }
      />
    );
  }

  const status = STATUS[visitor.status] ?? STATUS.pending;
  const StatusIcon = status.icon;
  const awaitingEntry = visitor.status === "pending" || visitor.status === "pre_registered";
  const rows = [
    ["Name", visitor.name],
    ["Visit date", visitor.visit_date],
    ["Host", visitor.host_name],
    ["Purpose", visitor.purpose],
  ].filter(([, value]) => value);

  return (
    <PublicPage
      icon={<StatusIcon aria-hidden="true" />}
      eyebrow="Visitor pass"
      title={status.title}
      description={status.next}
    >
      {awaitingEntry && <PassQr token={token} />}
      <dl className="m-0 divide-y divide-[#DCE2EA] rounded-xl border border-[#DCE2EA] bg-[#F5F7FA] px-4 text-sm">
        {rows.map(([label, value]) => (
          <div key={label} className="flex justify-between gap-4 py-3">
            <dt className="text-[#4A5B70]">{label}</dt>
            <dd className="m-0 min-w-0 break-words text-right font-semibold text-[#0D2842]">
              {value}
            </dd>
          </div>
        ))}
      </dl>
      {visitor.status === "checked_in" && (
        <Link
          href={`/exit/${token}`}
          className={actionButtonClass("primary", "lg", "w-full")}
        >
          Leaving? Open your exit pass
        </Link>
      )}
    </PublicPage>
  );
}
