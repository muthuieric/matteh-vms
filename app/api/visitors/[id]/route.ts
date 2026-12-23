import { NextResponse } from "next/server";
import { ApiAuthError, apiErrorResponse } from "@/lib/api-auth";
import { requireGateStaff } from "@/lib/visitors/access";
import { completeVisitorDetails, deleteUnusedVisitor } from "@/lib/visitors/service";

type Context = { params: Promise<{ id: string }> };

/** Adds the ID number, photo or host that a visitor has not given yet. */
export async function PATCH(request: Request, { params }: Context) {
  try {
    const { supabaseAdmin, companyId, visitorId, staff } = await requireGateStaff(request, params);
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body || typeof body !== "object") throw new ApiAuthError("Invalid request.", 400);
    await completeVisitorDetails(supabaseAdmin, companyId, visitorId, body, staff);
    return NextResponse.json({ success: true });
  } catch (error) {
    return apiErrorResponse(error, "The details could not be saved.");
  }
}

export async function DELETE(request: Request, { params }: Context) {
  try {
    const { supabaseAdmin, companyId, visitorId, staff } = await requireGateStaff(request, params);
    await deleteUnusedVisitor(supabaseAdmin, companyId, visitorId, staff);
    return NextResponse.json({ success: true });
  } catch (error) {
    return apiErrorResponse(error, "The visitor could not be deleted.");
  }
}
