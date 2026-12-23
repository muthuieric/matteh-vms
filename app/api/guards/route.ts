import { NextResponse } from "next/server";
import {
  requireRequestAuth,
  assertCompanyAccess,
  normalizeRole,
  apiErrorResponse,
} from "@/lib/api-auth";
import { assertBelongsToCompany } from "@/lib/api-resources";
import { requireAudit } from "@/lib/audit-log";
import { clampText, isUuid } from "@/lib/validation";
import { isStrongPassword, PASSWORD_REQUIREMENTS_MESSAGE } from "@/lib/policy";

/** The company's guards, newest first. */
export async function GET(request: Request) {
  try {
    const { ctx, supabaseAdmin } = await requireRequestAuth(request, {
      roles: ["company_admin"],
      requireCompany: true,
    });
    const { data, error } = await supabaseAdmin
      .from("profiles")
      .select("id, full_name, email, phone, role, gate_id")
      .eq("company_id", ctx.companyId!)
      .eq("role", "guard")
      .order("created_at", { ascending: false });
    if (error) throw error;
    return NextResponse.json({ data });
  } catch (error) {
    return apiErrorResponse(error, "Guards could not be loaded.");
  }
}

const phoneText = (value: unknown) =>
  typeof value === "string" ? clampText(value.trim(), 32) || null : null;

export async function POST(request: Request) {
  try {
    const { ctx, supabaseAdmin } = await requireRequestAuth(request, {
      roles: ["company_admin", "super_admin"],
      requireCompany: true,
    });

    const body = await request.json().catch(() => ({}));
    const { email, password, fullName, phone, companyId: bodyCompanyId, gateId } = body;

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

    try {
      await requireAudit(supabaseAdmin, {
        company_id: companyId,
        actor_id: ctx.userId,
        actor_role: ctx.role,
        action: "GUARD_CREATED",
        resource_type: "profile",
        resource_id: authData.user.id,
      });
    } catch (auditError) {
      await supabaseAdmin.auth.admin.deleteUser(authData.user.id);
      throw auditError;
    }

    const { error: profileError } = await supabaseAdmin
      .from("profiles")
      .insert({
        id: authData.user.id,
        company_id: companyId,
        role: "guard",
        full_name: fullName,
        email,
        phone: phoneText(phone),
        gate_id: gateId || null,
      });

    if (profileError) {
      await supabaseAdmin.auth.admin.deleteUser(authData.user.id);
      throw profileError;
    }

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

    await requireAudit(supabaseAdmin, {
      company_id: guardProfile.company_id,
      actor_id: ctx.userId,
      actor_role: ctx.role,
      action: "GUARD_DELETED",
      resource_type: "profile",
      resource_id: guardId,
    });

    const { error } = await supabaseAdmin.auth.admin.deleteUser(guardId);
    if (error) throw error;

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
    const { id, fullName, phone, gateId } = body;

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

    await requireAudit(supabaseAdmin, {
      company_id: guardProfile.company_id,
      actor_id: ctx.userId,
      actor_role: ctx.role,
      action: "GUARD_UPDATED",
      resource_type: "profile",
      resource_id: id,
      metadata: { gate_id: gateId || null },
    });

    const { error } = await supabaseAdmin
      .from("profiles")
      .update({
        full_name: fullName,
        gate_id: gateId || null,
        ...(phone === undefined ? {} : { phone: phoneText(phone) }),
      })
      .eq("id", id);

    if (error) throw error;

    return NextResponse.json({ success: true, message: "Guard profile updated successfully." });
  } catch (error) {
    return apiErrorResponse(error, "Failed to update guard account");
  }
}
