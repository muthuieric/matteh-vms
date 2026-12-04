import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { getAuthContextFromToken, getBearerToken, assertCompanyAccess } from "@/lib/api-auth";
import { isUuid } from "@/lib/validation";

export async function POST(request: Request) {
  try {
    const { companyId, logoUrl } = await request.json();

    if (!isUuid(companyId)) {
      return NextResponse.json({ error: "Invalid company ID" }, { status: 400 });
    }

    if (logoUrl !== null && typeof logoUrl !== "string") {
      return NextResponse.json({ error: "Invalid logo URL" }, { status: 400 });
    }

    const supabaseAdmin = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!
    );

    const token = getBearerToken(request);
    if (!token) {
      return NextResponse.json({ error: "Missing Authorization header" }, { status: 401 });
    }

    const profile = await getAuthContextFromToken(supabaseAdmin, token);
    if (!profile) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (profile.role !== "company_admin" && profile.role !== "super_admin") {
      return NextResponse.json({ error: "Forbidden: insufficient role" }, { status: 403 });
    }
    assertCompanyAccess(profile, companyId);

    const { error } = await supabaseAdmin
      .from("companies")
      .update({ logo_url: logoUrl || null })
      .eq("id", companyId);

    if (error) throw error;

    return NextResponse.json({ success: true, logo_url: logoUrl || null });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Failed to update branding";
    console.error("Branding Update Error:", message);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
