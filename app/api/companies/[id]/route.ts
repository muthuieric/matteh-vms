import { NextResponse } from "next/server";
import {
  requireRequestAuth,
  apiErrorResponse,
} from "@/lib/api-auth";
import { getSupabaseAdmin } from "@/lib/supabase-admin";

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    // Only a superadmin may delete a company.
    const { ctx, supabaseAdmin } = await requireRequestAuth(request, {
      roles: ["super_admin"],
    });

    const { id } = await params;
    const companyId = id;

    // Verify company exists
    const { data: company, error: fetchError } = await supabaseAdmin
      .from("companies")
      .select("id, name")
      .eq("id", companyId)
      .single();

    if (fetchError || !company) {
      return NextResponse.json({ error: "Company not found" }, { status: 404 });
    }

    const { error: deleteError } = await supabaseAdmin
      .from("companies")
      .delete()
      .eq("id", companyId);

    if (deleteError) throw deleteError;

    await supabaseAdmin
      .from("audit_logs")
      .insert({
        company_id: companyId,
        actor_id: ctx.userId,
        actor_role: ctx.role,
        action: "COMPANY_DELETED",
        resource_type: "company",
        resource_id: companyId,
      });

    return NextResponse.json({
      success: true,
      message: `Company "${company.name}" deleted`,
    });
  } catch (error) {
    return apiErrorResponse(error, "Failed to delete company");
  }
}
