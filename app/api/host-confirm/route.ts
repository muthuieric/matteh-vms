import { NextResponse } from "next/server";
import { apiErrorResponse } from "@/lib/api-auth";
import { logAudit } from "@/lib/audit-log";
import { requireVisitByCode } from "@/lib/visitors/access";

/** A host confirms that the visitor reached them, using the visitor's code. */
export async function POST(request: Request) {
  try {
    const { actor, body, visit } = await requireVisitByCode(request, "host-confirm");
    const visitor = {
      name: visit.name,
      purpose: visit.purpose,
      confirmed: Boolean(visit.host_confirmed),
    };
    if (body.action === "verify" || visitor.confirmed) {
      return NextResponse.json({ success: true, visitor });
    }

    const { error } = await actor.supabaseAdmin
      .from("visitors")
      .update({ host_confirmed: true })
      .eq("id", visit.id)
      .eq("company_id", actor.companyId);
    if (error) throw error;

    await logAudit(actor.supabaseAdmin, {
      company_id: actor.companyId,
      actor_id: actor.staff?.userId,
      actor_role: actor.staff?.role ?? "host",
      action: "HOST_CONFIRMED",
      resource_type: "visitor",
      resource_id: visit.id,
      metadata: { verified_by: "code" },
    });
    return NextResponse.json({ success: true, visitor: { ...visitor, confirmed: true } });
  } catch (error) {
    return apiErrorResponse(error, "The visit could not be confirmed.");
  }
}
