import { NextResponse } from "next/server";
import { apiErrorResponse, requireRequestAuth } from "@/lib/api-auth";
import { kenyaDayStart } from "@/lib/visitors/dates";

/** Platform totals, counted in the database (platform_stats in 0012). */
export async function GET(request: Request) {
  try {
    const { supabaseAdmin } = await requireRequestAuth(request, { roles: ["super_admin"] });
    const { data, error } = await supabaseAdmin.rpc("platform_stats", {
      p_today: kenyaDayStart().toISOString(),
    });
    if (error) throw error;
    return NextResponse.json(data);
  } catch (error) {
    return apiErrorResponse(error, "Superadmin stats could not be loaded.");
  }
}
