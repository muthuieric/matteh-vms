import { NextResponse } from "next/server";
import {
  requireRequestAuth,
  getBearerToken,
  getAuthContextFromToken,
  apiErrorResponse,
} from "@/lib/api-auth";
import { getSupabaseAdmin } from "@/lib/supabase-admin";

export async function POST(request: Request) {
  try {
    const token = getBearerToken(request);
    if (!token) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const supabaseAdmin = getSupabaseAdmin();
    // Always derive the target from the authenticated bearer token; never trust a body-supplied ID.
    const authCtx = await getAuthContextFromToken(supabaseAdmin, token);
    if (!authCtx) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const targetUserId = authCtx.userId;

    const { data: existingProfile } = await supabaseAdmin
      .from("profiles")
      .select("id, company_id, role, full_name, email")
      .eq("id", targetUserId)
      .maybeSingle();

    if (existingProfile) {
      return NextResponse.json({ success: true, profile: existingProfile });
    }

    const { data: authUserResult, error: authUserErr } = await supabaseAdmin.auth.admin.getUserById(
      targetUserId
    );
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
    let matchedHost: { id: string; company_id: string; name: string; email: string } | null =
      null;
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

    const upsertPayload = {
      id: targetUserId,
      company_id: companyId,
      role,
      full_name: fullName || email || "User",
      email,
      must_change_password: meta.must_change_password ?? true,
    };

    const { data: inserted, error: insertErr } = await supabaseAdmin
      .from("profiles")
      .upsert(upsertPayload, { onConflict: "id" })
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
            email,
          },
          { onConflict: "id" }
        )
        .select("id, company_id, role, full_name, email")
        .maybeSingle();

      return NextResponse.json({
        success: true,
        profile: fallbackInserted,
      });
    }

    return NextResponse.json({ success: true, profile: inserted });
  } catch (err) {
    console.error("profile-sync unhandled error:", err);
    return apiErrorResponse(err, "Failed to sync profile");
  }
}
