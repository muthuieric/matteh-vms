import { NextResponse } from "next/server";
import { apiErrorResponse } from "@/lib/api-auth";
import { requireVisitByCode } from "@/lib/visitors/access";
import { checkOutVisitor } from "@/lib/visitors/service";

/** Self check-out with the visitor's code. "verify" only shows whose visit it is. */
export async function POST(request: Request) {
  try {
    const { actor, body, visit } = await requireVisitByCode(request, "checkout");
    const visitor = { name: visit.name, checkedInAt: visit.checked_in_at };
    if (body.action === "verify") return NextResponse.json({ success: true, visitor });

    await checkOutVisitor(actor.supabaseAdmin, actor.companyId, visit.id, actor.staff);
    return NextResponse.json({ success: true, visitor });
  } catch (error) {
    return apiErrorResponse(error, "Check-out failed. Please speak to the guard.");
  }
}
