import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { requireRole } from "@/lib/api-auth";

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    await requireRole(supabaseAdmin, ["super_admin"]);
    const { count, error } = await supabaseAdmin
      .from("profiles")
      .select("id", { count: "exact", head: true })
      .eq("role", "guard");

    if (error) throw error;
    return NextResponse.json({ count: count || 0 });
  } catch (error) {
    console.error("Guards count query error:", error);
    return NextResponse.json({ count: 0, error: "Guards count could not be loaded." }, { status: 500 });
  }
}