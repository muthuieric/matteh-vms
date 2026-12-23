import { NextResponse } from "next/server";
import { ApiAuthError, apiErrorResponse, requireRequestAuth } from "@/lib/api-auth";
import { isUuid } from "@/lib/validation";
import { kenyaDayStart } from "@/lib/visitors/dates";

/** Visitor counts of one company. Super admins see numbers, not visitors. */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { supabaseAdmin } = await requireRequestAuth(request, { roles: ["super_admin"] });
    const { id } = await params;
    if (!isUuid(id)) throw new ApiAuthError("Company not found.", 404);

    const visitors = () =>
      supabaseAdmin
        .from("visitors")
        .select("id", { count: "exact", head: true })
        .eq("company_id", id);
    const count = async (query: ReturnType<typeof visitors>) => {
      const { count: total, error } = await query;
      if (error) throw error;
      return total ?? 0;
    };
    const [total, inside, departed, pending] = await Promise.all([
      count(visitors()),
      count(visitors().eq("status", "checked_in")),
      count(visitors().not("checked_in_at", "is", null).neq("status", "checked_in")),
      // A registration from an earlier day that led to no entry is not at the gate.
      count(visitors().eq("status", "pending").gte("created_at", kenyaDayStart().toISOString())),
    ]);
    return NextResponse.json({ total, inside, departed, pending });
  } catch (error) {
    return apiErrorResponse(error, "Visitor stats could not be loaded.");
  }
}
