import { NextResponse } from "next/server";
import {
  requireRequestAuth,
  assertCompanyAccess,
  apiErrorResponse,
} from "@/lib/api-auth";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { sendSms } from "@/lib/sms";
import { isUuid } from "@/lib/validation";

export async function POST(request: Request) {
  try {
    const { ctx, supabaseAdmin } = await requireRequestAuth(request, {
      roles: ["guard", "company_admin", "super_admin"],
      requireCompany: true,
    });

    const body = await request.json().catch(() => ({}));
    const visitorId = typeof body?.visitorId === "string" ? body.visitorId : "";
    const bodyCompanyId = typeof body?.companyId === "string" ? body.companyId : "";
    const hostPhone = typeof body?.hostPhone === "string" ? body.hostPhone : "";

    if (!isUuid(visitorId) || !isUuid(bodyCompanyId)) {
      return NextResponse.json({ error: "Invalid visitor or company ID" }, { status: 400 });
    }

    const companyId = ctx.companyId;
    if (!companyId) {
      return NextResponse.json({ error: "Company context required" }, { status: 403 });
    }
    if (bodyCompanyId !== companyId) {
      return NextResponse.json({ error: "companyId does not match your company" }, { status: 403 });
    }
    assertCompanyAccess(ctx, companyId);

    const { data: visitor, error: fetchError } = await supabaseAdmin
      .from("visitors")
      .select("id, name, status, company_id")
      .eq("id", visitorId)
      .eq("company_id", companyId)
      .maybeSingle();

    if (fetchError) throw fetchError;
    if (!visitor) {
      return NextResponse.json({ error: "Visitor not found in your company" }, { status: 404 });
    }

    const { error: updateError } = await supabaseAdmin
      .from("visitors")
      .update({ host_confirmed: true })
      .eq("id", visitorId)
      .eq("company_id", companyId);

    if (updateError) throw updateError;

    if (hostPhone) {
      await sendSms(
        hostPhone,
        `Visitor ${visitor.name} has arrived at reception.`
      ).catch((err) => console.error("Host SMS notification failed:", err));
    }

    await supabaseAdmin
      .from("audit_logs")
      .insert({
        company_id: companyId,
        actor_id: ctx.userId,
        actor_role: ctx.role,
        action: "HOST_CONFIRMED",
        resource_type: "visitor",
        resource_id: visitorId,
      });

    return NextResponse.json({ success: true });
  } catch (error) {
    return apiErrorResponse(error, "Confirmation failed");
  }
}
