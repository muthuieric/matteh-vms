import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { fetchGuardVisitors } from "@/lib/guard-dashboard";
import { getBearerToken, getAuthContextFromToken, assertCompanyAccess } from "@/lib/api-auth";

export async function GET(request: Request) {
  try {
    const supabaseAdmin = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!
    );

    const token = getBearerToken(request);
    const ctx = token ? await getAuthContextFromToken(supabaseAdmin, token) : null;
    if (!ctx) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (!["guard", "company_admin", "super_admin"].includes(ctx.role)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const { searchParams } = new URL(request.url);
    const companyId = searchParams.get("companyId");
    const gateId = searchParams.get("gateId");
    const status = searchParams.get("status");
    const search = searchParams.get("search");

    if (!companyId) {
      return NextResponse.json(
        { error: "companyId is required" },
        { status: 400 }
      );
    }

    try {
      assertCompanyAccess(ctx, companyId);
    } catch {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const visitors = await fetchGuardVisitors(supabaseAdmin, {
      companyId,
      gateId,
      status,
      search,
    });

    return NextResponse.json({ success: true, visitors });
  } catch (error: any) {
    console.error("Guard visitors error:", error);
    return NextResponse.json(
      { error: error.message || "Failed to fetch visitors" },
      { status: 500 }
    );
  }
}