import { NextResponse } from "next/server";
import {
  requireRequestAuth,
  assertCompanyAccess,
  normalizeRole,
  apiErrorResponse,
} from "@/lib/api-auth";
import { assertBelongsToCompany } from "@/lib/api-resources";
import { isUuid } from "@/lib/validation";
import { isStrongPassword, PASSWORD_REQUIREMENTS_MESSAGE } from "@/lib/policy";

export async function POST(request: Request) {
  try {
    const { ctx, supabaseAdmin } = await requireRequestAuth(request, {
      roles: ["company_admin", "super_admin"],
      requireCompany: true,
    });

    const body = await request.json().catch(() => ({}));
    const { email, password, fullName, bodyCompanyId, gateId } = body;

    const companyId = ctx.companyId;
    if (!companyId) {
      return NextResponse.json({ error: "Company context required" }, { status: 403 });
    }
    if (bodyCompanyId && bodyCompanyId !== companyId) {
      return NextResponse.json({ error: "companyId does not match your company" }, { status: 403 });
    }
    assertCompanyAccess(ctx, companyId);

    if (!email || !password || !fullName) {
      return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
    }
    if (!isStrongPassword(password)) {
      return NextResponse.json({ error: PASSWORD_REQUIREMENTS_MESSAGE }, { status: 400 });
    }

    await assertBelongsToCompany(supabaseAdmin, "gates", gateId, companyId, "Gate");

    const { data: authData, error: authError } = await supabaseAdmin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
    });

    if (authError) throw authError;

    const { error: profileError } = await supabaseAdmin
      .from("profiles")
      .insert({
        id: authData.user.id,
        company_id: companyId,
        role: "guard",
        full_name: fullName,
        gate_id: gateId || null,
      });

    if (profileError) {
      await supabaseAdmin.auth.admin.deleteUser(authData.user.id);
      throw profileError;
    }

    await supabaseAdmin
      .from("audit_logs")
      .insert({
        company_id: companyId,
        actor_id: ctx.userId,
        actor_role: ctx.role,
        action: "GUARD_CREATED",
        resource_type: "profile",
        resource_id: authData.user.id,
      });

    return NextResponse.json({ success: true, message: "Guard account created successfully." });
  } catch (error) {
    return apiErrorResponse(error, "Failed to create guard account");
  }
}

export async function DELETE(request: Request) {
  try {
    const { ctx, supabaseAdmin } = await requireRequestAuth(request, {
      roles: ["company_admin", "super_admin"],
      requireCompany: true,
    });

    const { searchParams } = new URL(request.url);
    const guardId = searchParams.get("id");

    if (!guardId || !isUuid(guardId)) {
      return NextResponse.json({ error: "Guard ID is required" }, { status: 400 });
    }

    const { data: guardProfile } = await supabaseAdmin
      .from("profiles")
      .select("company_id, role")
      .eq("id", guardId)
      .maybeSingle();

    if (!guardProfile || normalizeRole(guardProfile.role) !== "guard") {
      return NextResponse.json({ error: "Guard not found" }, { status: 404 });
    }

    assertCompanyAccess(ctx, guardProfile.company_id);

    const { error } = await supabaseAdmin.auth.admin.deleteUser(guardId);
    if (error) throw error;

    await supabaseAdmin
      .from("audit_logs")
      .insert({
        company_id: guardProfile.company_id,
        actor_id: ctx.userId,
        actor_role: ctx.role,
        action: "GUARD_DELETED",
        resource_type: "profile",
        resource_id: guardId,
      });

    return NextResponse.json({ success: true, message: "Guard account permanently deleted." });
  } catch (error) {
    return apiErrorResponse(error, "Failed to delete guard account");
  }
}

export async function PUT(request: Request) {
  try {
    const { ctx, supabaseAdmin } = await requireRequestAuth(request, {
      roles: ["company_admin", "super_admin"],
      requireCompany: true,
    });

    const body = await request.json().catch(() => ({}));
    const { id, fullName, gateId } = body;

    if (!id || !isUuid(id) || !fullName) {
      return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
    }

    const { data: guardProfile } = await supabaseAdmin
      .from("profiles")
      .select("company_id, role")
      .eq("id", id)
      .maybeSingle();

    if (!guardProfile || normalizeRole(guardProfile.role) !== "guard") {
      return NextResponse.json({ error: "Guard not found" }, { status: 404 });
    }

    assertCompanyAccess(ctx, guardProfile.company_id);

    await assertBelongsToCompany(supabaseAdmin, "gates", gateId, guardProfile.company_id, "Gate");

    const { error } = await supabaseAdmin
      .from("profiles")
      .update({ full_name: fullName, gate_id: gateId || null })
      .eq("id", id);

    if (error) throw error;

    return NextResponse.json({ success: true, message: "Guard profile updated successfully." });
  } catch (error) {
    return apiErrorResponse(error, "Failed to update guard account");
  }
}
