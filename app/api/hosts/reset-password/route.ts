import { NextResponse } from "next/server";
import { requireRequestAuth, assertCompanyAccess, apiErrorResponse } from "@/lib/api-auth";
import { isUuid } from "@/lib/validation";
import { generateTemporaryPassword } from "@/lib/policy";
import { requireAudit } from "@/lib/audit-log";

/**
 * Issues a temporary password for a host.
 *
 * An existing login is only touched when its profile is already a host of the same
 * company. The role is read from profiles, never from auth metadata, and an email
 * that already belongs to another account is refused rather than linked.
 */
export async function POST(request: Request) {
  try {
    const { hostId, companyId } = await request.json();
    if (!isUuid(hostId)) return NextResponse.json({ error: "Invalid host ID" }, { status: 400 });
    if (!isUuid(companyId)) return NextResponse.json({ error: "Invalid company ID" }, { status: 400 });

    const { ctx, supabaseAdmin } = await requireRequestAuth(request, {
      roles: ["company_admin", "super_admin"],
    });
    assertCompanyAccess(ctx, companyId);

    const { data: host, error: hostError } = await supabaseAdmin
      .from("hosts")
      .select("id, name, email, user_id, company_id")
      .eq("id", hostId)
      .eq("company_id", companyId)
      .maybeSingle();

    if (hostError) throw hostError;
    if (!host) return NextResponse.json({ error: "Host not found." }, { status: 404 });

    const email = host.email?.trim().toLowerCase();
    if (!email) {
      return NextResponse.json({ error: "Host does not have an email address." }, { status: 400 });
    }

    await requireAudit(supabaseAdmin, {
      company_id: companyId,
      actor_id: ctx.userId,
      actor_role: ctx.role,
      action: "HOST_PASSWORD_RESET",
      resource_type: "host",
      resource_id: host.id,
    });

    const tempPassword = generateTemporaryPassword();

    if (host.user_id) {
      // The role and company filters make this one check-and-set: a profile that is
      // not a host of this company matches no row, so nothing about it is changed.
      const { data: flagged, error: flagError } = await supabaseAdmin
        .from("profiles")
        .update({ must_change_password: true })
        .eq("id", host.user_id)
        .eq("company_id", companyId)
        .eq("role", "host")
        .select("id");

      if (flagError) throw flagError;
      if (!flagged?.length) {
        return NextResponse.json(
          { error: "The login linked to this host is not a host account of this company." },
          { status: 409 }
        );
      }

      // If this fails the host keeps the old password but must change it at next
      // sign-in, which is the safe direction.
      const { error: updateError } = await supabaseAdmin.auth.admin.updateUserById(host.user_id, {
        password: tempPassword,
      });
      if (updateError) throw updateError;
    } else {
      const { data: created, error: createError } = await supabaseAdmin.auth.admin.createUser({
        email,
        password: tempPassword,
        email_confirm: true,
        user_metadata: { name: host.name },
      });

      if (createError || !created?.user) {
        // Depending on the Auth version this is a code or only a message.
        const code = (createError as { code?: string } | null)?.code;
        if (code === "email_exists" || /already.*registered/i.test(createError?.message || "")) {
          return NextResponse.json(
            { error: "That email address already has a login. Use a different email for this host." },
            { status: 409 }
          );
        }
        throw createError ?? new Error("Auth user was not created.");
      }

      const userId = created.user.id;
      try {
        const { error: profileError } = await supabaseAdmin.from("profiles").upsert(
          {
            id: userId,
            company_id: companyId,
            role: "host",
            full_name: host.name,
            email,
            must_change_password: true,
          },
          { onConflict: "id" }
        );
        if (profileError) throw profileError;

        // user_id must still be empty, so two concurrent requests cannot both link.
        const { data: linked, error: linkError } = await supabaseAdmin
          .from("hosts")
          .update({ user_id: userId })
          .eq("id", host.id)
          .eq("company_id", companyId)
          .is("user_id", null)
          .select("id");
        if (linkError) throw linkError;
        if (!linked?.length) throw new Error("Host was linked to another login at the same time.");
      } catch (setupError) {
        // Only the account created above is removed.
        const { error: profileCleanup } = await supabaseAdmin.from("profiles").delete().eq("id", userId);
        const { error: authCleanup } = await supabaseAdmin.auth.admin.deleteUser(userId);
        if (profileCleanup || authCleanup) {
          console.error("Host login rollback incomplete", { userId, profileCleanup, authCleanup });
        }
        throw setupError;
      }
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
