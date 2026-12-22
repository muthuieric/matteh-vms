import { NextResponse } from "next/server";
import {
  requireRequestAuth,
  apiErrorResponse,
} from "@/lib/api-auth";

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    // Only a super_admin may soft-delete (archive) a company.
    const { ctx, supabaseAdmin } = await requireRequestAuth(request, {
      roles: ["super_admin"],
    });

    const { id } = await params;
    const companyId = id;
    const now = new Date().toISOString();

    // Verify company exists and is not already archived
    const { data: company, error: fetchError } = await supabaseAdmin
      .from("companies")
      .select("id, name, deleted_at")
      .eq("id", companyId)
      .is("deleted_at", null)
      .single();

    if (fetchError || !company) {
      return NextResponse.json(
        { error: "Company not found or already archived" },
        { status: 404 }
      );
    }

    const { error: archiveError } = await supabaseAdmin
      .from("companies")
      .update({
        deleted_at: now,
        deleted_by: ctx.userId,
        is_locked: true,
      })
      .eq("id", companyId)
      .is("deleted_at", null);

    if (archiveError) throw archiveError;

    await supabaseAdmin
      .from("audit_logs")
      .insert({
        company_id: companyId,
        actor_id: ctx.userId,
        actor_role: ctx.role,
        action: "COMPANY_ARCHIVED",
        resource_type: "company",
        resource_id: companyId,
        metadata: {
          deleted_at: now,
          previous_name: company.name,
        },
      });

    return NextResponse.json({
      success: true,
      message: `Company "${company.name}" archived`,
    });
  } catch (error) {
    return apiErrorResponse(error, "Failed to archive company");
  }
}