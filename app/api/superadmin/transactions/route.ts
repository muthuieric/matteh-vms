import { NextResponse } from "next/server";
import { apiErrorResponse, requireRequestAuth } from "@/lib/api-auth";
import { fetchAll } from "@/lib/fetch-all";

export async function GET(request: Request) {
  try {
    const { supabaseAdmin } = await requireRequestAuth(request, { roles: ["super_admin"] });
    const transactions = await fetchAll((from, to) =>
      supabaseAdmin
        .from("transactions")
        .select(
          "id, created_at, amount, tracking_id, provider, provider_reference, external_reference, status, companies(name, subscription_status)"
        )
        .order("created_at", { ascending: false })
        .order("id")
        .range(from, to)
    );
    return NextResponse.json({ transactions });
  } catch (error) {
    return apiErrorResponse(error, "Transactions could not be loaded.");
  }
}
