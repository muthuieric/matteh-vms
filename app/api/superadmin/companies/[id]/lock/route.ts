import { NextResponse } from "next/server";
import { requireRequestAuth, apiErrorResponse } from "@/lib/api-auth";
import { requireAudit } from "@/lib/audit-log";
import { isUuid } from "@/lib/validation";

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { ctx, supabaseAdmin } = await requireRequestAuth(request, {
      roles: ["super_admin"],
    });

    const { id } = await params;
    if (!id || !isUuid(id)) {
      return NextResponse.json({ error: "Invalid company ID." }, { status: 400 });
    }

    const rawBody = await request.json().catch(() => null);
    if (!rawBody || typeof rawBody !== "object") {
      return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
    }

    const body = rawBody as Record<string, unknown>;
    const updates: Record<string, unknown> = {};

    if (typeof body.is_locked === "boolean") {
      updates.is_locked = body.is_locked;
    }
    if (typeof body.hard_locked === "boolean") {
      updates.hard_locked = body.hard_locked;
      if (body.hard_locked) {
        updates.is_locked = true;
      }
    }

    if (Object.keys(updates).length === 0) {
      return NextResponse.json(
        { error: "Provide boolean is_locked or hard_locked." },
        { status: 400 }
      );
    }

    const { data: company, error: lookupError } = await supabaseAdmin
      .from("companies")
      .select("id")
      .eq("id", id)
      .is("deleted_at", null)
      .maybeSingle();
    if (lookupError) throw lookupError;
    if (!company) return NextResponse.json({ error: "Company not found." }, { status: 404 });

    await requireAudit(supabaseAdmin, {
      company_id: id,
      actor_id: ctx.userId,
      actor_role: ctx.role,
      action: "SUPERADMIN_COMPANY_LOCK_UPDATED",
      resource_type: "company",
      resource_id: id,
      metadata: { ...updates },
    });

    updates.updated_at = new Date().toISOString();

    const { data: updated, error } = await supabaseAdmin
      .from("companies")
      .update(updates)
      .eq("id", id)
      .is("deleted_at", null)
      .select("id, name, is_locked, hard_locked")
      .maybeSingle();

    if (error) throw error;
    if (!updated) {
      return NextResponse.json({ error: "Company not found." }, { status: 404 });
    }

    return NextResponse.json({ success: true, company: updated });
  } catch (error) {
    return apiErrorResponse(error, "Failed to update tenant lock status.");
  }
}
