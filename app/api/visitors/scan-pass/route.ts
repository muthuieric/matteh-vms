import { NextResponse } from "next/server";
import { ApiAuthError, apiErrorResponse, requireRequestAuth } from "@/lib/api-auth";
import { verifyVisitorPassToken } from "@/lib/visitor-pass";
import { getGateVisitor } from "@/lib/visitors/list";
import { checkInVisitor } from "@/lib/visitors/service";

/**
 * Lets in the holder of a scanned visitor pass. The signature replaces the SMS
 * code; the company, visit date, single use and restriction checks still apply.
 */
export async function POST(request: Request) {
  try {
    const { ctx, supabaseAdmin } = await requireRequestAuth(request, {
      roles: ["guard", "company_admin"],
      requireCompany: true,
    });
    const body = await request.json().catch(() => null);
    const visitorId =
      typeof body?.token === "string" ? verifyVisitorPassToken(body.token) : null;
    if (!visitorId) throw new ApiAuthError("This pass is not valid or has expired.", 400);

    await checkInVisitor(supabaseAdmin, ctx.companyId!, visitorId, { kind: "pass" }, ctx);
    return NextResponse.json({
      success: true,
      visitor: await getGateVisitor(supabaseAdmin, ctx.companyId!, visitorId),
    });
  } catch (error) {
    return apiErrorResponse(error, "The pass could not be checked. Enter the visit code instead.");
  }
}
