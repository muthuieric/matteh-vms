import type { SupabaseClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import {
  ApiAuthError,
  apiErrorResponse,
  requireRequestAuth,
  type AuthContext,
} from "@/lib/api-auth";
import { isUuid } from "@/lib/validation";
import { toGateVisitor, VISITOR_COLUMNS, type VisitorRow } from "@/lib/visitors/list";
import { createVisitor } from "@/lib/visitors/service";

/** Hosts may only act as themselves; admins may act for any host of the company. */
async function resolveHostId(
  supabase: SupabaseClient,
  ctx: AuthContext,
  requested: unknown
): Promise<string> {
  let query = supabase.from("hosts").select("id").eq("company_id", ctx.companyId!);
  if (ctx.role === "host") query = query.eq("user_id", ctx.userId);
  if (requested !== undefined && requested !== null) {
    if (!isUuid(requested)) throw new ApiAuthError("Host not found.", 404);
    query = query.eq("id", requested);
  } else if (ctx.role !== "host") {
    throw new ApiAuthError("hostId is required.", 400);
  }

  const { data, error } = await query.limit(1).maybeSingle();
  if (error) throw error;
  if (!data) throw new ApiAuthError("Host not found.", 404);
  return data.id;
}

/** Books a visit ahead and returns the pass to send to the visitor. */
export async function POST(request: Request) {
  try {
    const { ctx, supabaseAdmin } = await requireRequestAuth(request, {
      roles: ["host", "company_admin"],
      requireCompany: true,
    });
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body) throw new ApiAuthError("Invalid request.", 400);

    const hostId = await resolveHostId(supabaseAdmin, ctx, body.hostId);
    const visitor = await createVisitor(supabaseAdmin, ctx.companyId!, { ...body, hostId }, ctx, {
      issuePass: true,
      preRegistration: true,
    });

    const { error } = await supabaseAdmin
      .from("visitors")
      .update({ pre_registered_by: ctx.userId })
      .eq("id", visitor.id);
    if (error) throw error;

    return NextResponse.json({ success: true, visitor }, { status: 201 });
  } catch (error) {
    return apiErrorResponse(error, "Pre-registration failed");
  }
}

export async function GET(request: Request) {
  try {
    const { ctx, supabaseAdmin } = await requireRequestAuth(request, {
      roles: ["host", "company_admin"],
      requireCompany: true,
    });
    const requested = new URL(request.url).searchParams.get("hostId");
    const hostId = await resolveHostId(supabaseAdmin, ctx, requested);

    const { data, error } = await supabaseAdmin
      .from("visitors")
      .select(VISITOR_COLUMNS)
      .eq("host_id", hostId)
      .eq("company_id", ctx.companyId!)
      .order("created_at", { ascending: false })
      .limit(50);
    if (error) throw error;

    const visitors = await Promise.all(((data ?? []) as VisitorRow[]).map(toGateVisitor));
    // A host needs to know who is coming, not their ID number.
    return NextResponse.json({
      success: true,
      visitors: visitors.map((visitor) => ({ ...visitor, id_number: null })),
    });
  } catch (error) {
    return apiErrorResponse(error, "Failed to fetch host visitors");
  }
}
