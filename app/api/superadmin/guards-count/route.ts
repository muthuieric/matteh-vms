import { NextResponse } from "next/server";
import { requireRequestAuth, apiErrorResponse } from "@/lib/api-auth";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const { supabaseAdmin } = await requireRequestAuth(request, {
      roles: ["super_admin"],
    });
    const { count, error } = await supabaseAdmin
      .from("profiles")
      .select("id", { count: "exact", head: true })
      .eq("role", "guard");

    if (error) throw error;
    return NextResponse.json({ count: count || 0 });
  } catch (error) {
    if (error instanceof Error && error.name === "ApiAuthError") {
      return apiErrorResponse(error);
    }
    console.error("Guards count query error:", error);
    return NextResponse.json({ count: 0, error: "Guards count could not be loaded." }, { status: 500 });
  }
}
