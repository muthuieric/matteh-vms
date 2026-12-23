import { NextResponse } from "next/server";
import { ApiAuthError, apiErrorResponse, requireRequestAuth } from "@/lib/api-auth";
import { isUuid } from "@/lib/validation";

/** Visitor counts of one company. Super admins see numbers, not visitors. */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { supabaseAdmin } = await requireRequestAuth(request, { roles: ["super_admin"] });
    const { id } = await params;
    if (!isUuid(id)) throw new ApiAuthError("Company not found.", 404);

    const count = async (statuses?: string[]) => {
      const query = supabaseAdmin
        .from("visitors")
        .select("id", { count: "exact", head: true })
        .eq("company_id", id);
      const { count: total, error } = await (statuses ? query.in("status", statuses) : query);
      if (error) throw error;
      return total ?? 0;
    };
    const [total, inside, departed, pending] = await Promise.all([
      count(),
      count(["checked_in"]),
      count(["checked_out", "auto_checked_out"]),
      count(["pending", "pre_registered"]),
    ]);
    return NextResponse.json({ total, inside, departed, pending });
  } catch (error) {
    return apiErrorResponse(error, "Visitor stats could not be loaded.");
  }
}
