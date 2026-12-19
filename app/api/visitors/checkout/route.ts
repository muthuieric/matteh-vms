import { NextResponse } from "next/server";
import { requireRequestAuth, assertCompanyAccess, apiErrorResponse } from "@/lib/api-auth";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { isUuid } from "@/lib/validation";

export async function POST(request: Request) {
  try {
    const { ctx, supabaseAdmin } = await requireRequestAuth(request, {
      roles: ["guard", "company_admin", "super_admin"],
      requireCompany: true,
    });

    const body = await request.json().catch(() => null);
    const bodyCompanyId = typeof body?.companyId === "string" ? body.companyId : "";
    const otp = typeof body?.otp === "string" ? body.otp : "";
    const action = typeof body?.action === "string" ? body.action : "";

    const companyId = ctx.companyId;
    if (!companyId) {
      return NextResponse.json({ error: "Company context required" }, { status: 403 });
    }
    if (bodyCompanyId && bodyCompanyId !== companyId) {
      return NextResponse.json({ error: "companyId does not match your company" }, { status: 403 });
    }
    assertCompanyAccess(ctx, companyId);

    if (!otp) {
      return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
    }

    const { data: visitors, error: fetchError } = await supabaseAdmin
      .from("visitors")
      .select("id, name, phone, status, checked_in_at")
      .eq("company_id", companyId)
      .eq("otp_code", otp.trim())
      .eq("status", "checked_in")
      .order("created_at", { ascending: false })
      .limit(1);

    if (fetchError) throw fetchError;

    if (!visitors || visitors.length === 0) {
      return NextResponse.json({ error: "Invalid code or you are already checked out." }, { status: 404 });
    }

    const activeVisitor = visitors[0];

    if (action === "verify") {
      return NextResponse.json({ success: true, visitor: activeVisitor });
    }

    const { error: updateError } = await supabaseAdmin
      .from("visitors")
      .update({
        status: "checked_out",
        checked_out_at: new Date().toISOString(),
      })
      .eq("id", activeVisitor.id)
      .eq("company_id", companyId);

    if (updateError) throw updateError;

    await supabaseAdmin
      .from("audit_logs")
      .insert({
        company_id: companyId,
        actor_id: ctx.userId,
        actor_role: ctx.role,
        action: "VISITOR_CHECKED_OUT",
        resource_type: "visitor",
        resource_id: activeVisitor.id,
      });

    return NextResponse.json({ success: true, message: "Checked out successfully", visitorName: activeVisitor.name });
  } catch (error) {
    return apiErrorResponse(error, "Server Error during checkout");
  }
}
