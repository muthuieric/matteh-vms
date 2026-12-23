import { NextResponse } from "next/server";
import { requireRequestAuth, apiErrorResponse } from "@/lib/api-auth";
import { requireAudit } from "@/lib/audit-log";
import { isUuid } from "@/lib/validation";
import { isStrongPassword, PASSWORD_REQUIREMENTS_MESSAGE } from "@/lib/policy";

export async function POST(request: Request) {
  try {
    // Only a superadmin may create company_admin accounts.
    const { ctx, supabaseAdmin } = await requireRequestAuth(request, {
      roles: ["super_admin"],
    });

    const body = await request.json().catch(() => ({}));
    const { email, password, fullName, bodyCompanyId } = body;

    const companyId = typeof bodyCompanyId === "string" ? bodyCompanyId : "";
    if (!isUuid(companyId)) {
      return NextResponse.json({ error: "Invalid company ID" }, { status: 400 });
    }
    if (!email || !password || !fullName) {
      return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
    }
    if (!isStrongPassword(password)) {
      return NextResponse.json({ error: PASSWORD_REQUIREMENTS_MESSAGE }, { status: 400 });
    }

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
        action: "ADMIN_CREATED",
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
        role: "company_admin",
        full_name: fullName,
      });

    if (profileError) {
      await supabaseAdmin.auth.admin.deleteUser(authData.user.id);
      throw profileError;
    }

    return NextResponse.json({
      success: true,
      message: "Company Admin account created successfully.",
    });
  } catch (error) {
    return apiErrorResponse(error, "Admin creation failed");
  }
}
