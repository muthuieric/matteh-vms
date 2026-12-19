import { NextResponse } from "next/server";
import {
  requireRequestAuth,
  assertCompanyAccess,
  apiErrorResponse,
} from "@/lib/api-auth";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { isUuid } from "@/lib/validation";

export async function POST(request: Request) {
  try {
    // Host confirmation is a guarded/staff action: require an authenticated
    // staff member of the visitor's company.
    const { ctx, supabaseAdmin } = await requireRequestAuth(request, {
      roles: ["guard", "company_admin", "super_admin"],
      requireCompany: true,
    });

    const body = await request.json().catch(() => null);
    const visitorId = typeof body?.visitorId === "string" ? body.visitorId : "";
    const bodyCompanyId = typeof body?.companyId === "string" ? body.companyId : "";

    if (!isUuid(visitorId) || !isUuid(bodyCompanyId)) {
      return NextResponse.json({ error: "Invalid visitor or company ID" }, { status: 400 });
    }

    // Never trust client-supplied companyId; verify the visitor belongs to the
    // caller's company before mutating.
    const { data: visitor } = await supabaseAdmin
      .from("visitors")
      .select("id, company_id, status")
      .eq("id", visitorId)
      .maybeSingle();

    if (!visitor) {
      return NextResponse.json({ error: "Visitor not found" }, { status: 404 });
    }

    const effectiveCompanyId =
      ctx.role === "super_admin" ? bodyCompanyId : ctx.companyId;

    if (visitor.company_id !== effectiveCompanyId) {
      return NextResponse.json(
        { error: "Forbidden: visitor not in your company" },
        { status: 403 }
      );
    }

    assertCompanyAccess(ctx, effectiveCompanyId as string);

    const { error } = await supabaseAdmin
      .from("visitors")
      .update({ host_confirmed: true })
      .eq("id", visitorId)
      .eq("company_id", effectiveCompanyId);

    if (error) throw error;

    await supabaseAdmin
      .from("audit_logs")
      .insert({
        company_id: effectiveCompanyId,
        actor_id: ctx.userId,
        actor_role: ctx.role,
        action: "HOST_CONFIRMED",
        resource_type: "visitor",
        resource_id: visitorId,
      });

    return NextResponse.json({ success: true });
  } catch (error) {
    return apiErrorResponse(error, "Host confirmation failed");
  }
}
