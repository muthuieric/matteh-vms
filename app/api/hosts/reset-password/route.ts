import { NextResponse } from "next/server";
import { requireRequestAuth, assertCompanyAccess, apiErrorResponse } from "@/lib/api-auth";
import { assertResourceCompanyAccess } from "@/lib/api-resources";
import { isUuid } from "@/lib/validation";
import { generateTemporaryPassword } from "@/lib/password-policy";

export async function POST(request: Request) {
  try {
    const { hostId, companyId } = await request.json();
    if (!isUuid(hostId)) return NextResponse.json({ error: "Invalid host ID" }, { status: 400 });
    if (!isUuid(companyId)) return NextResponse.json({ error: "Invalid company ID" }, { status: 400 });

    // Authenticate from the Bearer token (requireRole on the service-role
    // client never has a session and always failed).
    const { ctx, supabaseAdmin } = await requireRequestAuth(request, {
      roles: ["company_admin", "super_admin"],
    });
    assertCompanyAccess(ctx, companyId);
    await assertResourceCompanyAccess(supabaseAdmin, ctx, "hosts", hostId);

    const { data: host, error: hostError } = await supabaseAdmin
      .from("hosts")
      .select("id, name, email, user_id, company_id")
      .eq("id", hostId)
      .eq("company_id", companyId)
      .single();

    if (hostError || !host) {
      return NextResponse.json({ error: "Host not found." }, { status: 404 });
    }

    if (!host.email) {
      return NextResponse.json({ error: "Host does not have an email address." }, { status: 400 });
    }

    const tempPassword = generateTemporaryPassword();

    if (!host.user_id) {
      const { data: createdUser, error: createError } = await supabaseAdmin.auth.admin.createUser({
        email: host.email.trim().toLowerCase(),
        password: tempPassword,
        email_confirm: true,
        user_metadata: {
          role: "host",
          companyId,
          hostId: host.id,
          name: host.name,
          must_change_password: true,
        },
      });

      if (createError) {
        const isAlreadyRegistered = createError.message?.toLowerCase().includes("already registered");
        if (isAlreadyRegistered) {
          const { data: existingUsers } = await supabaseAdmin.auth.admin.listUsers();
          const found = existingUsers?.users?.find((u: { email?: string | null }) => u.email?.toLowerCase() === host.email?.toLowerCase());
          if (found) {
            await supabaseAdmin.from("hosts").update({ user_id: found.id }).eq("id", host.id);
            await supabaseAdmin.auth.admin.updateUserById(found.id, {
              password: tempPassword,
              user_metadata: {
                ...found.user_metadata,
                role: "host",
                companyId,
                hostId: host.id,
                must_change_password: true,
              },
            });
            await supabaseAdmin.from("profiles").upsert({
              id: found.id,
              company_id: companyId,
              role: "host",
              full_name: host.name,
              email: host.email,
              must_change_password: true,
            }, { onConflict: "id" });

            return NextResponse.json({
              success: true,
              defaultPassword: tempPassword,
              message: `Password reset to ${tempPassword}. Host must change password on login.`,
            });
          }
        }
        throw createError;
      }

      if (createdUser?.user) {
        await supabaseAdmin.from("hosts").update({ user_id: createdUser.user.id }).eq("id", host.id);
        await supabaseAdmin.from("profiles").upsert({
          id: createdUser.user.id,
          company_id: companyId,
          role: "host",
          full_name: host.name,
          email: host.email,
          must_change_password: true,
        }, { onConflict: "id" });
      }
    } else {
      const { error: updateError } = await supabaseAdmin.auth.admin.updateUserById(host.user_id, {
        password: tempPassword,
        user_metadata: {
          role: "host",
          companyId,
          hostId: host.id,
          must_change_password: true,
        },
      });

      if (updateError) throw updateError;

      await supabaseAdmin.from("profiles").upsert({
        id: host.user_id,
        company_id: companyId,
        role: "host",
        full_name: host.name,
        email: host.email,
        must_change_password: true,
      }, { onConflict: "id" });
    }

    return NextResponse.json({
      success: true,
      defaultPassword: tempPassword,
      message: `Password for ${host.name} reset to ${tempPassword}. Host will be prompted to change password upon login.`,
    });
  } catch (error) {
    if (error instanceof Error && error.name === "ApiAuthError") {
      return apiErrorResponse(error);
    }
    console.error("Host reset password error:", error);
    return NextResponse.json({ error: "Could not reset host password." }, { status: 500 });
  }
}