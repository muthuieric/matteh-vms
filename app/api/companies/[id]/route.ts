import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { getAuthContextFromToken, getBearerToken } from "@/lib/api-auth";

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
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

    if (profile.role !== "super_admin" && profile.role !== "superadmin") {
      return NextResponse.json({ error: "Forbidden: super admin required" }, { status: 403 });
    }

    const companyId = id;

    // Verify company exists
    const { data: company, error: fetchError } = await supabaseAdmin
      .from("companies")
      .select("id, name")
      .eq("id", companyId)
      .single();

    if (fetchError || !company) {
      return NextResponse.json({ error: "Company not found" }, { status: 404 });
    }

    // Delete the company (cascades to visitors, transactions, etc. via ON DELETE CASCADE)
    const { error: deleteError } = await supabaseAdmin
      .from("companies")
      .delete()
      .eq("id", companyId);

    if (deleteError) throw deleteError;

    return NextResponse.json({ success: true, message: `Company "${company.name}" deleted` });

  } catch (error: any) {
    console.error("Delete company error:", error);
    return NextResponse.json({ error: error.message || "Failed to delete company" }, { status: 500 });
  }
}
