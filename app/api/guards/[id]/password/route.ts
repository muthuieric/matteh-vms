import { NextResponse } from "next/server";
import {
  requireRequestAuth,
  assertCompanyAccess,
  apiErrorResponse,
} from "@/lib/api-auth";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { isStrongPassword, PASSWORD_REQUIREMENTS_MESSAGE } from "@/lib/password-policy";
import { isUuid } from "@/lib/validation";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { ctx, supabaseAdmin } = await requireRequestAuth(request, {
      roles: ["company_admin", "super_admin"],
      requireCompany: true,
    });

    const { id: guardId } = await context.params;
    const { password } = await request.json().catch(() => ({}));

    if (!guardId || !isUuid(guardId)) {
      return NextResponse.json({ error: "Guard ID is required" }, { status: 400 });
    }
    if (!password) {
      return NextResponse.json({ error: "New password is required" }, { status: 400 });
    }
    if (!isStrongPassword(password)) {
      return NextResponse.json({ error: PASSWORD_REQUIREMENTS_MESSAGE }, { status: 400 });
    }

    const { data: guardProfile } = await supabaseAdmin
      .from("profiles")
      .select("company_id, role")
      .eq("id", guardId)
      .maybeSingle();

    if (!guardProfile || guardProfile.role !== "guard") {
      return NextResponse.json({ error: "Guard not found" }, { status: 404 });
    }

    assertCompanyAccess(ctx, guardProfile.company_id);

    const { error: updateError } = await supabaseAdmin.auth.admin.updateUserById(
      guardId,
      { password }
    );

    if (updateError) {
      return NextResponse.json(
        { error: "Failed to update guard password" },
        { status: 500 }
      );
    }

    await supabaseAdmin
      .from("audit_logs")
      .insert({
        company_id: guardProfile.company_id,
        actor_id: ctx.userId,
        actor_role: ctx.role,
        action: "GUARD_PASSWORD_RESET",
        resource_type: "profile",
        resource_id: guardId,
      });

    return NextResponse.json({ success: true, message: "Password updated successfully." });
  } catch (error) {
    return apiErrorResponse(error, "Failed to update guard password");
  }
}
