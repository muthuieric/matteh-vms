import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { verifyVisitorPassToken } from "@/lib/visitor-pass";
import { logAudit } from "@/lib/audit-log";

// Public exit-confirmation endpoint. Authenticated solely by the signed,
// expiring token embedded in the visitor's exit pass. No bearer auth needed
// because the token is the credential and is single-use-in-effect (checks
// status is still checked_in; a second call returns 409).
export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => null);
    const token = typeof body?.token === "string" ? body.token : "";
    if (!token) {
      return NextResponse.json({ error: "Missing token" }, { status: 400 });
    }

    const visitorId = verifyVisitorPassToken(token);
    if (!visitorId) {
      return NextResponse.json({ error: "Invalid or expired exit token" }, { status: 401 });
    }

    const supabaseAdmin = getSupabaseAdmin();
    const { data: visitor, error } = await supabaseAdmin
      .from("visitors")
      .select("id, company_id, name, status, checked_in_at")
      .eq("id", visitorId)
      .single();

    if (error || !visitor) {
      return NextResponse.json({ error: "Exit pass not found" }, { status: 404 });
    }

    if (visitor.status !== "checked_in") {
      return NextResponse.json({ error: "Pass is not active for exit" }, { status: 409 });
    }

    const { error: updateError } = await supabaseAdmin
      .from("visitors")
      .update({
        status: "checked_out",
        checked_out_at: new Date().toISOString(),
      })
      .eq("id", visitor.id)
      .eq("status", "checked_in");

    if (updateError) throw updateError;

    await logAudit(supabaseAdmin, {
      company_id: visitor.company_id,
      actor_id: visitor.id,
      actor_role: "visitor",
      action: "VISITOR_CHECKED_OUT",
      resource_type: "visitor",
      resource_id: visitor.id,
    });

    return NextResponse.json({ success: true, message: "Checked out successfully" });
  } catch (error) {
    console.error("Exit confirm failed:", error);
    return NextResponse.json({ error: "Server Error" }, { status: 500 });
  }
}
