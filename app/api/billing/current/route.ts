import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { getAuthContextFromToken, getBearerToken, assertCompanyAccess } from "@/lib/api-auth";
import { getCurrentBillingSummary } from "@/lib/billing/server";
import { isUuid } from "@/lib/validation";

function getSupabaseAdmin() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );
}

export async function GET(req: Request) {
  try {
    const supabaseAdmin = getSupabaseAdmin();
    const { searchParams } = new URL(req.url);
    const companyId = searchParams.get("companyId");
    if (!companyId || !isUuid(companyId)) return NextResponse.json({ error: "Invalid company ID" }, { status: 400 });

    const token = getBearerToken(req);
    if (!token) {
      return NextResponse.json({ error: "Missing Authorization header" }, { status: 401 });
    }

    const profile = await getAuthContextFromToken(supabaseAdmin, token);
    if (!profile) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const allowedRoles = ["company_admin", "super_admin"];
    if (!allowedRoles.includes(profile.role)) {
      return NextResponse.json({ error: "Forbidden: insufficient role" }, { status: 403 });
    }

    assertCompanyAccess(profile, companyId);

    const summary = await getCurrentBillingSummary(companyId, supabaseAdmin);
    return NextResponse.json(summary);
  } catch (error) {
    console.error("Billing summary error:", error);
    return NextResponse.json({ error: "Billing summary could not be loaded." }, { status: 500 });
  }
}
