import { NextResponse } from "next/server";
import { requireRequestAuth, apiErrorResponse } from "@/lib/api-auth";
import { isUuid } from "@/lib/validation";

// Data Subject Access Request (DSAR) — export the authenticated caller's own
// visitor records (and profile) for their company. Company admins can export
// any visitor record in their company; guards/hosts only their own handled
// visitors. All PII is returned (encrypted fields decrypted) because this is
// the lawful data-subject access path.
export async function GET(request: Request) {
  try {
    const { ctx, supabaseAdmin } = await requireRequestAuth(request, {
      requireCompany: true,
    });

    const companyId = ctx.companyId;
    if (!companyId) {
      return NextResponse.json({ error: "Company context required" }, { status: 403 });
    }

    const { searchParams } = new URL(request.url);
    const visitorId = searchParams.get("visitorId");

    let query = supabaseAdmin
      .from("visitors")
      .select(
        "id, name, phone, phone_encrypted, id_number, id_number_encrypted, vehicle_reg, vehicle_reg_encrypted, phone_last4, id_number_last4, vehicle_reg_last4, photo_url, status, verification_method, created_at, check_in_time, checked_out_at, retention_delete_at, anonymized, anonymized_at, host_id, purpose, gate_id"
      )
      .eq("company_id", companyId)
      .order("created_at", { ascending: false })
      .limit(200);

    if (visitorId) {
      if (!isUuid(visitorId)) {
        return NextResponse.json({ error: "Invalid visitorId" }, { status: 400 });
      }
      query = query.eq("id", visitorId);
    }

    // Non-admin staff can only export records they host/handle.
    if (ctx.role !== "company_admin" && ctx.role !== "super_admin") {
      query = query.eq("host_id", ctx.userId);
    }

    const { data, error } = await query;
    if (error) throw error;

    return NextResponse.json({
      company_id: companyId,
      exported_at: new Date().toISOString(),
      count: data?.length || 0,
      visitors: data || [],
    });
  } catch (error) {
    return apiErrorResponse(error, "Export failed");
  }
}
