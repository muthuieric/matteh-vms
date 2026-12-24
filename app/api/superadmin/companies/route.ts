import { NextResponse } from "next/server";
import { ApiAuthError, apiErrorResponse, requireRequestAuth } from "@/lib/api-auth";
import { requireAudit } from "@/lib/audit-log";
import { fetchAll } from "@/lib/fetch-all";
import { clampText } from "@/lib/validation";

const COLUMNS =
  "id, name, logo_url, address, contact_name, contact_email, contact_phone, created_at, subscription_status, plan_tier, is_locked, hard_locked, current_balance, amount_paid, subscription_ends_at";

export async function GET(request: Request) {
  try {
    const { supabaseAdmin } = await requireRequestAuth(request, { roles: ["super_admin"] });
    const companies = await fetchAll((from, to) =>
      supabaseAdmin
        .from("companies")
        .select(COLUMNS)
        .is("deleted_at", null)
        .order("created_at", { ascending: false })
        .order("id")
        .range(from, to)
    );
    return NextResponse.json({ companies });
  } catch (error) {
    return apiErrorResponse(error, "Companies could not be loaded.");
  }
}

/** Months granted up front. amount_paid only ever changes through a payment. */
const PLANS: Record<string, { status: string; months: number }> = {
  trial_1: { status: "trial", months: 1 },
  trial_2: { status: "trial", months: 2 },
  basic: { status: "paid", months: 1 },
  none: { status: "unpaid", months: 0 },
};

export async function POST(request: Request) {
  try {
    const { ctx, supabaseAdmin } = await requireRequestAuth(request, { roles: ["super_admin"] });
    const body = await request.json().catch(() => null);
    const name = typeof body?.name === "string" ? clampText(body.name.trim(), 160) : "";
    if (!name) throw new ApiAuthError("Enter the company name.", 400);
    const plan = Object.hasOwn(PLANS, body?.plan) ? PLANS[body.plan] : null;
    if (!plan) throw new ApiAuthError("Choose how the company starts.", 400);

    const id = crypto.randomUUID();
    let endsAt: string | null = null;
    if (plan.months) {
      const end = new Date();
      end.setMonth(end.getMonth() + plan.months);
      endsAt = end.toISOString();
    }

    await requireAudit(supabaseAdmin, {
      company_id: null,
      actor_id: ctx.userId,
      actor_role: ctx.role,
      action: "COMPANY_CREATED",
      resource_type: "company",
      resource_id: id,
      metadata: { plan: body.plan, subscription_ends_at: endsAt },
    });
    const { error } = await supabaseAdmin.from("companies").insert({
      id,
      name,
      subscription_status: plan.status,
      subscription_ends_at: endsAt,
      is_locked: plan.months === 0,
      hard_locked: plan.months === 0,
      ...(body.plan === "basic" ? { plan_tier: "basic" } : {}),
    });
    if (error) throw error;
    return NextResponse.json({ success: true, id }, { status: 201 });
  } catch (error) {
    return apiErrorResponse(error, "The company could not be created.");
  }
}
