import { NextResponse } from "next/server";
import { apiErrorResponse } from "@/lib/api-auth";
import { requireGateStaff } from "@/lib/visitors/access";
import { checkOutVisitor } from "@/lib/visitors/service";

type Context = { params: Promise<{ id: string }> };

export async function POST(request: Request, { params }: Context) {
  try {
    const { supabaseAdmin, companyId, visitorId, staff } = await requireGateStaff(request, params);
    await checkOutVisitor(supabaseAdmin, companyId, visitorId, staff);
    return NextResponse.json({ success: true });
  } catch (error) {
    return apiErrorResponse(error, "The visitor could not be checked out.");
  }
}
