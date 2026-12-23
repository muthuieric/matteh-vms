import { NextResponse } from "next/server";
import { apiErrorResponse } from "@/lib/api-auth";
import { requireGateStaff } from "@/lib/visitors/access";
import { checkInVisitor } from "@/lib/visitors/service";

type Context = { params: Promise<{ id: string }> };

export async function POST(request: Request, { params }: Context) {
  try {
    const { supabaseAdmin, companyId, visitorId, staff } = await requireGateStaff(request, params);
    const body = await request.json().catch(() => null);
    await checkInVisitor(
      supabaseAdmin,
      companyId,
      visitorId,
      body?.inPerson === true ? { kind: "in_person" } : { kind: "code", code: body?.code },
      staff
    );
    return NextResponse.json({ success: true });
  } catch (error) {
    return apiErrorResponse(error, "The visitor could not be checked in.");
  }
}
