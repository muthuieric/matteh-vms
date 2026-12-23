import Link from "next/link";
import { CalendarX2 } from "lucide-react";
import { PublicPage } from "@/components/PublicPage";
import { actionButtonClass } from "@/components/ui/action-button";

/** Booking ahead was removed. This page only answers links that were shared before. */
export default async function PreRegisterClosedPage({
  params,
}: {
  params: Promise<{ companyId: string }>;
}) {
  const { companyId } = await params;
  return (
    <PublicPage
      icon={<CalendarX2 aria-hidden="true" />}
      title="Visits are no longer booked ahead"
      description="Register at the gate when you arrive. The guard will text you a code to let you in."
    >
      <Link href={`/${companyId}/gate`} className={actionButtonClass("primary", "lg", "w-full")}>
        I am at the gate now
      </Link>
    </PublicPage>
  );
}
