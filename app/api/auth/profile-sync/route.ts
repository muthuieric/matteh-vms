import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

export async function POST(request: Request) {
  try {
    const authHeader = request.headers.get("authorization") || "";
    const token = authHeader.match(/^Bearer\s+(.+)$/i)?.[1];

    if (!token) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const supabaseAnon = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
    );
    const { data: authData } = await supabaseAnon.auth.getUser(token);
    if (!authData?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Always derive the target from the authenticated user; never trust a body-supplied ID.
    const targetUserId = authData.user.id;

    const { data: existingProfile } = await supabaseAdmin
      .from("profiles")
      .select("id, company_id, role, full_name, email")
      .eq("id", targetUserId)
      .maybeSingle();

    if (existingProfile) {
      return NextResponse.json({ success: true, profile: existingProfile });
    }

    const { data: authUserResult, error: authUserErr } = await supabaseAdmin.auth.admin.getUserById(targetUserId);
    if (authUserErr || !authUserResult?.user) {
      return NextResponse.json({ error: "User not found in auth service" }, { status: 404 });
    }

    const user = authUserResult.user;
    const meta = user.user_metadata || {};
    let role = (meta.role || "").trim().toLowerCase();
    let companyId = meta.companyId || meta.company_id || null;
    let fullName = meta.name || meta.full_name || null;
    const email = user.email || null;

    // Look up a matching host record by user_id first (safe UUID filter),
    // then fall back to email match only when needed.
    let matchedHost: { id: string; company_id: string; name: string; email: string } | null = null;
    if (targetUserId) {
      const { data: byUserId } = await supabaseAdmin
        .from("hosts")
        .select("id, company_id, name, email")
        .eq("user_id", targetUserId)
        .maybeSingle();
      matchedHost = byUserId;
    }
    if (!matchedHost && email) {
      const { data: byEmail } = await supabaseAdmin
        .from("hosts")
        .select("id, company_id, name, email")
        .ilike("email", email)
        .maybeSingle();
      matchedHost = byEmail;
    }

    if (matchedHost) {
      role = role || "host";
      companyId = companyId || matchedHost.company_id;
      fullName = fullName || matchedHost.name;

      await supabaseAdmin
        .from("hosts")
        .update({ user_id: targetUserId })
        .eq("id", matchedHost.id);
    }

    if (!role && matchedHost) {
      role = "host";
    }

    if (!role) {
      role = "host";
    }

    let savedProfile = null;
    try {
      const { data: inserted, error: insertErr } = await supabaseAdmin
        .from("profiles")
        .upsert(
          {
            id: targetUserId,
            company_id: companyId,
            role,
            full_name: fullName || email || "User",
            email,
            must_change_password: meta.must_change_password ?? true,
          },
          { onConflict: "id" }
        )
        .select("id, company_id, role, full_name, email")
        .maybeSingle();

      if (insertErr) {
        console.warn("profile-sync upsert warning:", insertErr.message);
        const { data: fallbackInserted } = await supabaseAdmin
          .from("profiles")
          .upsert(
            {
              id: targetUserId,
              company_id: companyId,
              role,
              full_name: fullName || email || "User",
            },
            { onConflict: "id" }
          )
          .select("id, company_id, role, full_name, email")
          .maybeSingle();

        savedProfile = fallbackInserted;
      } else {
        savedProfile = inserted;
      }
    } catch (dbErr) {
      console.warn("profile-sync database exception:", dbErr);
    }

    const finalProfile = savedProfile || {
      id: targetUserId,
      company_id: companyId,
      role,
      full_name: fullName || "User",
      email,
    };

    return NextResponse.json({ success: true, profile: finalProfile });
  } catch (err) {
    console.error("profile-sync unhandled error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to sync profile" },
      { status: 500 }
    );
  }
}