import { NextResponse } from "next/server";
import { ApiAuthError, apiErrorResponse } from "@/lib/api-auth";
import { requireDataSubjectVisit } from "@/lib/visitors/data-subject";
import { ERASURE_REASONS, eraseVisitor } from "@/lib/visitors/erasure";

/** Erases a visitor's personal data on request. The database writes the audit row. */
export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => null);
    const { ctx, supabaseAdmin, visit } = await requireDataSubjectVisit(request, body?.visitorId);
    const reason = body?.reason ?? "data_subject_request";
    if (!ERASURE_REASONS.includes(reason)) {
      throw new ApiAuthError(`reason must be one of: ${ERASURE_REASONS.join(", ")}.`, 400);
    }

    const result = await eraseVisitor(supabaseAdmin, visit, reason, {
      userId: ctx.userId,
      role: ctx.role,
    });
    if (result === "not_found") throw new ApiAuthError("Visitor not found.", 404);
    if (result === "still_inside") {
      throw new ApiAuthError("Check this visitor out before erasing their data.", 409);
    }
    return NextResponse.json({ success: true, alreadyErased: result === "already_erased" });
  } catch (error) {
    return apiErrorResponse(error, "The erasure did not complete. Please try again.");
  }
}
