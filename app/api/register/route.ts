import { NextResponse } from "next/server";
import { apiErrorResponse } from "@/lib/api-auth";
import { logAudit } from "@/lib/audit-log";
import { ADMIN_NOTIFICATION_EMAIL, sendNewRegistrationAlert } from "@/lib/email";
import { isStrongPassword, PASSWORD_REQUIREMENTS_MESSAGE } from "@/lib/policy";
import { distributedRateLimit, getClientIp } from "@/lib/rate-limit";
import { MAX_IMAGE_BYTES, readImage, storeCompanyLogo } from "@/lib/storage";
import { findAuthUserIdByEmail, getEmailsByUserIds, getSupabaseAdmin } from "@/lib/supabase-admin";
import { clampText, isValidEmail, isValidKenyanPhone, requireKenyanPhoneNumber } from "@/lib/validation";

function text(value: unknown, max: number): string {
  return typeof value === "string" ? clampText(value.trim(), max) : "";
}

/** The form sends the chosen logo inline. Links to other sites are not accepted. */
function logoFromDataUrl(value: unknown): File | null {
  const match =
    typeof value === "string" && value.length <= MAX_IMAGE_BYTES * 1.4
      ? /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(value)
      : null;
  return match ? new File([Buffer.from(match[2], "base64")], "logo", { type: match[1] }) : null;
}

export async function POST(request: Request) {
  try {
    const rate = await distributedRateLimit(`register:${getClientIp(request)}`, 5, 60_000);
    if (!rate.allowed) {
      return NextResponse.json(
        { error: "Too many registration attempts. Try again later." },
        { status: 429 }
      );
    }

    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    const companyName = text(body?.companyName, 160);
    const address = text(body?.address, 300);
    const fullName = text(body?.fullName, 160);
    const email = text(body?.email, 254).toLowerCase();
    const phone = text(body?.phone, 32);
    const password = typeof body?.password === "string" ? body.password : "";

    if (!companyName || !fullName || !email || !password) {
      return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
    }
    if (!isValidEmail(email)) {
      return NextResponse.json({ error: "Invalid email address" }, { status: 400 });
    }
    if (!isStrongPassword(password)) {
      return NextResponse.json({ error: PASSWORD_REQUIREMENTS_MESSAGE }, { status: 400 });
    }
    if (phone && !isValidKenyanPhone(phone)) {
      return NextResponse.json({ error: "Invalid phone number format" }, { status: 400 });
    }

    const supabaseAdmin = getSupabaseAdmin();

    const { data: existingCompany, error: companyLookupError } = await supabaseAdmin
      .from("companies")
      .select("id")
      .eq("name", companyName)
      .limit(1);
    if (companyLookupError) throw companyLookupError;
    if (existingCompany.length) {
      return NextResponse.json({ error: "Company name already registered" }, { status: 409 });
    }

    // A login without a profile is left over from a registration that failed
    // half-way. It is removed first, so the steps below run exactly once.
    const existingUser = await findAuthUserIdByEmail(supabaseAdmin, email);
    if (existingUser) {
      const { data: profile, error: profileLookupError } = await supabaseAdmin
        .from("profiles")
        .select("id")
        .eq("id", existingUser.id)
        .maybeSingle();
      if (profileLookupError) throw profileLookupError;
      if (profile) {
        return NextResponse.json(
          { error: "Account already exists for this email" },
          { status: 409 }
        );
      }
      const { error: orphanError } = await supabaseAdmin.auth.admin.deleteUser(existingUser.id);
      if (orphanError) throw orphanError;
    }

    const contactPhone = phone ? requireKenyanPhoneNumber(phone) : null;
    const { data: company, error: companyError } = await supabaseAdmin
      .from("companies")
      .insert({
        name: companyName,
        address: address || null,
        contact_name: fullName,
        contact_email: email,
        contact_phone: contactPhone,
        // Nothing works before approval, not even the gates.
        is_locked: true,
        hard_locked: true,
        subscription_status: "pending_approval",
        amount_paid: 0,
      })
      .select("id, name")
      .single();
    if (companyError) throw companyError;

    // Undo only what this request created.
    let userId: string | null = null;
    try {
      const { data: created, error: authError } = await supabaseAdmin.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
      });
      if (authError) throw authError;
      userId = created.user.id;

      const { error: profileError } = await supabaseAdmin.from("profiles").insert({
        id: userId,
        company_id: company.id,
        full_name: fullName,
        role: "company_admin",
      });
      if (profileError) throw profileError;
    } catch (setupError) {
      const undo = [
        userId ? await supabaseAdmin.auth.admin.deleteUser(userId) : null,
        await supabaseAdmin.from("companies").delete().eq("id", company.id),
      ];
      if (undo.some((step) => step?.error)) {
        console.error("Registration rollback incomplete", { companyId: company.id, userId });
      }
      throw setupError;
    }

    await logAudit(supabaseAdmin, {
      company_id: company.id,
      actor_id: userId,
      actor_role: "company_admin",
      action: "COMPANY_REGISTERED",
      resource_type: "company",
      resource_id: company.id,
    });

    // The logo is optional; it can be added later in the dashboard.
    const logo = logoFromDataUrl(body?.logoUrl);
    if (logo) {
      try {
        const logoUrl = await storeCompanyLogo(company.id, await readImage(logo));
        const { error: logoError } = await supabaseAdmin
          .from("companies")
          .update({ logo_url: logoUrl })
          .eq("id", company.id);
        if (logoError) throw logoError;
      } catch (logoError) {
        console.error("Registration logo was not saved:", logoError);
      }
    }

    // A failed alert does not undo the registration.
    try {
      let recipients = ADMIN_NOTIFICATION_EMAIL ? [ADMIN_NOTIFICATION_EMAIL] : [];
      if (recipients.length === 0) {
        const { data: superAdmins } = await supabaseAdmin
          .from("profiles")
          .select("id")
          .eq("role", "super_admin");
        recipients = await getEmailsByUserIds(
          supabaseAdmin,
          (superAdmins ?? []).map((profile) => profile.id)
        );
      }
      await Promise.all(
        recipients.map((to) =>
          sendNewRegistrationAlert({
            to,
            companyName: company.name,
            contactName: fullName,
            contactEmail: email,
            contactPhone,
            companyId: company.id,
          })
        )
      );
    } catch (emailErr) {
      // Email failures should not block registration
      console.error("Registration email error:", emailErr);
    }

    return NextResponse.json({ success: true, companyId: company.id });
  } catch (error) {
    return apiErrorResponse(error, "Registration failed. Please try again.");
  }
}
