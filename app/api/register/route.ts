import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { isValidKenyanPhone, requireKenyanPhoneNumber } from "@/lib/validation";
import { isStrongPassword, PASSWORD_REQUIREMENTS_MESSAGE } from "@/lib/password-policy";
import { rateLimit, getClientIp } from "@/lib/rate-limit";
import { sendNewRegistrationAlert, ADMIN_NOTIFICATION_EMAIL } from "@/lib/email";

// We MUST use the Service Role Key here to safely bypass RLS
// and to be allowed to create Auth users on the backend.
const supabaseAdmin = getSupabaseAdmin();

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function POST(request: Request) {
  try {
    // Rate limit per IP (5 registrations per minute)
    const ip = getClientIp(request);
    const rate = rateLimit(`register:${ip}`, 5, 60_000);
    if (!rate.allowed) {
      return NextResponse.json({ error: "Too many registration attempts. Try again later." }, { status: 429 });
    }

    const { companyName, address, fullName, email, phone, password, logoUrl } = await request.json();

    if (!companyName || !fullName || !email || !password) {
      return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
    }

    // Email format validation
    if (!EMAIL_REGEX.test(String(email).trim())) {
      return NextResponse.json({ error: "Invalid email address" }, { status: 400 });
    }

    // Password strength validation
    if (!isStrongPassword(password)) {
      return NextResponse.json({ error: PASSWORD_REQUIREMENTS_MESSAGE }, { status: 400 });
    }

    // Phone validation (optional but validated if provided)
    if (phone && !isValidKenyanPhone(phone)) {
      return NextResponse.json({ error: "Invalid phone number format" }, { status: 400 });
    }

    const trimmedEmail = String(email).trim().toLowerCase();

    // Check for duplicate email in auth
    const { data: existingUsers } = await supabaseAdmin.auth.admin.listUsers({
      page: 1,
      perPage: 1000,
    });
    const existingUser = (existingUsers?.users || []).find(u => u.email?.toLowerCase() === trimmedEmail);
    if (existingUser) {
      const { data: prof } = await supabaseAdmin.from("profiles").select("id").eq("id", existingUser.id).maybeSingle();
      if (prof) {
        return NextResponse.json({ error: "Account already exists for this email" }, { status: 409 });
      }
      // Orphaned auth user with no profile - clean up so registration can proceed
      await supabaseAdmin.auth.admin.deleteUser(existingUser.id);
    }

    // Check for duplicate company name
    const { data: existingCompany } = await supabaseAdmin
      .from("companies")
      .select("id")
      .eq("name", companyName.trim())
      .maybeSingle();
    if (existingCompany) {
      return NextResponse.json({ error: "Company name already registered" }, { status: 409 });
    }

    // 1. Create the Company (Locked & Pending, saving all contact info)
    const { data: company, error: companyError } = await supabaseAdmin
      .from("companies")
      .insert([{
        name: companyName.trim(),
        address: address?.trim() || null,
        contact_name: fullName.trim(),
        contact_email: trimmedEmail,
        contact_phone: phone ? requireKenyanPhoneNumber(phone) : null,
        logo_url: logoUrl || null,
        is_locked: true,
        subscription_status: "pending_approval",
        amount_paid: 0
      }])
      .select()
      .single();

    if (companyError) throw companyError;

    // 2. Create the Admin User in Supabase Auth
    const authResult = await supabaseAdmin.auth.admin.createUser({
      email: trimmedEmail,
      password: password,
      email_confirm: true,
    });

    // If auth user already exists (e.g. orphaned from a prior partial registration),
    // clean up the orphan and retry once.
    if (
      authResult.error &&
      /already (been )?registered|already exists/i.test(authResult.error.message || "")
    ) {
      const { data: usersData } = await supabaseAdmin.auth.admin.listUsers({
        page: 1,
        perPage: 1000,
      });
      const orphan = (usersData?.users || []).find(
        (u) => u.email?.toLowerCase() === trimmedEmail
      );
      if (orphan) {
        const { data: prof } = await supabaseAdmin
          .from("profiles")
          .select("id")
          .eq("id", orphan.id)
          .maybeSingle();
        if (!prof) {
          await supabaseAdmin.auth.admin.deleteUser(orphan.id);
          const retry = await supabaseAdmin.auth.admin.createUser({
            email: trimmedEmail,
            password: password,
            email_confirm: true,
          });
          if (retry.error) throw retry.error;
          if (!retry.data?.user) throw new Error("Auth user creation failed on retry");
        }
      }
    }

    if (authResult.error) {
      await supabaseAdmin.from("companies").delete().eq("id", company.id);
      return NextResponse.json(
        { error: authResult.error.message || "Failed to create account" },
        { status: 500 }
      );
    }

    const userId = authResult.data?.user?.id;
    if (!userId) throw new Error("Auth user creation failed");

    // 3. Create the Profile linking the User to the new Company
    const { error: profileError } = await supabaseAdmin
      .from("profiles")
      .insert([{
        id: userId,
        company_id: company.id,
        full_name: fullName.trim(),
        role: "company_admin",
      }]);

    if (profileError) {
      // Rollback auth user and company
      await supabaseAdmin.auth.admin.deleteUser(userId);
      await supabaseAdmin.from("companies").delete().eq("id", company.id);
      return NextResponse.json(
        { error: profileError.message || "Failed to create profile" },
        { status: 500 }
      );
    }

    // 4. Send emails (non-blocking: do not fail registration if email fails)
    try {
      // Determine admin notification recipients
      const adminEmails: string[] = [];
      if (ADMIN_NOTIFICATION_EMAIL) {
        adminEmails.push(ADMIN_NOTIFICATION_EMAIL);
      } else {
        // Fallback: query superadmin emails
        const { data: superAdminProfiles } = await supabaseAdmin
          .from("profiles")
          .select("id")
          .or("role.eq.super_admin,role.eq.superadmin");

        const superAdminIds = (superAdminProfiles || []).map(p => p.id);

        if (superAdminIds.length > 0) {
          const { data: superAdminUsers } = await supabaseAdmin.auth.admin.listUsers({
            page: 1,
            perPage: 1000,
          });
          const superAdminEmails = (superAdminUsers?.users || [])
            .filter(u => superAdminIds.includes(u.id) && u.email)
            .map(u => u.email!);
          adminEmails.push(...superAdminEmails);
        }
      }

      // Alert each admin
      await Promise.all(adminEmails.map(adminEmail =>
        sendNewRegistrationAlert({
          to: adminEmail,
          companyName: company.name,
          contactName: fullName.trim(),
          contactEmail: trimmedEmail,
          contactPhone: phone ? requireKenyanPhoneNumber(phone) : undefined,
          companyId: company.id,
        })
      ));
    } catch (emailErr) {
      // Email failures should not block registration
      console.error("Registration email error:", emailErr);
    }

    return NextResponse.json({ success: true, companyId: company.id });

  } catch (error) {
    console.error("Registration Error:", error);
    return NextResponse.json({ error: error instanceof Error ? error.message : "Registration failed" }, { status: 500 });
  }
}