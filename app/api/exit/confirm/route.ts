import { NextResponse } from "next/server";
import { ApiAuthError, apiErrorResponse } from "@/lib/api-auth";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { verifyVisitorPassToken } from "@/lib/visitor-pass";
import { limitPublicCalls } from "@/lib/visitors/access";
import { checkOutVisitor } from "@/lib/visitors/service";

/**
 * Submitted by the form on the exit pass page. The signed, expiring pass is the
 * credential; a visit that is already closed cannot be closed again.
 */
export async function POST(request: Request) {
  try {
    await limitPublicCalls(request, "exit", 10);
    const form = await request.formData();
    const token = String(form.get("token") ?? "");
    const visitorId = verifyVisitorPassToken(token);
    if (!visitorId) throw new ApiAuthError("This exit pass is invalid or has expired.", 401);

    const supabaseAdmin = getSupabaseAdmin();
    const { data: visitor, error } = await supabaseAdmin
      .from("visitors")
      .select("company_id")
      .eq("id", visitorId)
      .maybeSingle();
    if (error) throw error;
    if (!visitor) throw new ApiAuthError("This exit pass was not found.", 404);

    await checkOutVisitor(supabaseAdmin, visitor.company_id, visitorId, null);
    // The page then shows the pass as used.
    return new Response(null, {
      status: 303,
      headers: { Location: `/exit/${encodeURIComponent(token)}` },
    });
  } catch (error) {
    return apiErrorResponse(error, "Check-out failed. Please speak to the guard.");
  }
}
