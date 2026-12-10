import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { getAuthContextFromToken, getBearerToken, assertCompanyAccess } from "@/lib/api-auth";
import { isUuid } from "@/lib/validation";
import { addOneMonth, calculateMonthlyCharge, isTrialPlan, normalizePlan, canChooseVerificationMethod } from "@/lib/billing/pricing";

function getSupabaseAdmin() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );
}

function isMissingColumnError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const candidate = error as { code?: string; message?: string };
  return candidate.code === "42703" || candidate.code === "PGRST204" || /column .* does not exist|Could not find .* column/i.test(candidate.message || "");
}

async function getAuth(request: Request): Promise<{ profile: any; supabaseAdmin: any } | { error: string; status: number }> {
  const supabaseAdmin = getSupabaseAdmin();
  const token = getBearerToken(request);
  if (!token) {
    return { error: "Missing Authorization header", status: 401 };
  }
  const profile = await getAuthContextFromToken(supabaseAdmin, token);
  if (!profile) {
    return { error: "Unauthorized", status: 401 };
  }
  return { profile, supabaseAdmin };
}

export async function POST(request: Request) {
  try {
    const authResult = await getAuth(request);
    if ("error" in authResult) {
      return NextResponse.json({ error: authResult.error }, { status: authResult.status });
    }
    const { profile, supabaseAdmin } = authResult;

    const { companyId, planTier } = await request.json();
    if (!isUuid(companyId)) return NextResponse.json({ error: "Invalid company ID" }, { status: 400 });
    const newPlan = normalizePlan(planTier);

    const allowedRoles = ["company_admin", "super_admin"];
    if (!allowedRoles.includes(profile.role)) {
      return NextResponse.json({ error: "Forbidden: insufficient role" }, { status: 403 });
    }
    assertCompanyAccess(profile, companyId);

    if ((isTrialPlan(newPlan) || newPlan === "custom") && profile.role !== "super_admin") {
      return NextResponse.json({ error: "Unauthorized request." }, { status: 403 });
    }

    let companyResult = await supabaseAdmin
      .from("companies")
      .select("created_at, plan_tier, pending_plan_tier, pending_plan_effective_at, billing_period_start, billing_period_end, current_balance, is_locked, hard_locked")
      .eq("id", companyId)
      .single();

    if (isMissingColumnError(companyResult.error)) {
      companyResult = await supabaseAdmin
        .from("companies")
        .select("created_at, plan_tier, billing_period_start, billing_period_end, current_balance, is_locked")
        .eq("id", companyId)
        .single();
    }

    const { data: company, error: fetchError } = companyResult;
    if (fetchError) throw fetchError;
    if (company?.is_locked || company?.hard_locked || Number(company?.current_balance || 0) > 0) {
      return NextResponse.json({ error: "Settle outstanding balance / unlock company before changing plan." }, { status: 403 });
    }

    const now = new Date();
    const periodStart = company?.billing_period_start || now.toISOString();
    const periodEnd = company?.billing_period_end || addOneMonth(new Date(periodStart)).toISOString();
    const trialEnd = addOneMonth(now).toISOString();
    let currentBalance = Number(company?.current_balance || 0);
    let subscriptionStatus = "active";
    let isLocked = Boolean(company?.is_locked);
    let hardLocked = Boolean(company?.hard_locked);

    const updatePayload: Record<string, unknown> = {
      plan_tier: newPlan,
      pending_plan_tier: null,
      pending_plan_effective_at: null,
      billing_period_start: isTrialPlan(newPlan) ? now.toISOString() : periodStart,
      billing_period_end: isTrialPlan(newPlan) ? trialEnd : periodEnd,
    };

    if (canChooseVerificationMethod(newPlan)) {
      updatePayload.visitor_verification_method = "qr_pass";
    }

    if (isTrialPlan(newPlan)) {
      currentBalance = 0;
      subscriptionStatus = "trial";
      isLocked = false;
      hardLocked = false;
      updatePayload.subscription_status = subscriptionStatus;
      updatePayload.current_balance = currentBalance;
      updatePayload.is_locked = false;
      updatePayload.hard_locked = false;
      updatePayload.subscription_ends_at = trialEnd;
      updatePayload.subscription_expires_at = trialEnd;
    } else if (newPlan === "custom") {
      currentBalance = 0;
      subscriptionStatus = "active";
      isLocked = false;
      hardLocked = Boolean(company?.hard_locked);
      updatePayload.subscription_status = subscriptionStatus;
      updatePayload.current_balance = currentBalance;
      updatePayload.is_locked = false;
      updatePayload.subscription_ends_at = null;
      updatePayload.subscription_expires_at = null;
    } else {
      const { count, error: visitorsError } = await supabaseAdmin
        .from("visitors")
        .select("id", { count: "exact", head: true })
        .eq("company_id", companyId)
        .gte("created_at", periodStart)
        .lt("created_at", periodEnd);

      if (visitorsError) throw visitorsError;

      currentBalance = calculateMonthlyCharge(newPlan, count || 0).totalAmount;
      subscriptionStatus = currentBalance > 0 ? "unpaid" : "active";
      if (currentBalance <= 0) {
        isLocked = false;
      }
      updatePayload.subscription_status = subscriptionStatus;
      updatePayload.current_balance = currentBalance;
      updatePayload.is_locked = isLocked;
      updatePayload.subscription_ends_at = null;
      updatePayload.subscription_expires_at = null;
    }

    let { error: updateError } = await supabaseAdmin.from("companies").update(updatePayload).eq("id", companyId);
    if (isMissingColumnError(updateError)) {
      delete updatePayload.hard_locked;
      const retry = await supabaseAdmin.from("companies").update(updatePayload).eq("id", companyId);
      updateError = retry.error;
    }

    if (updateError) throw updateError;

    return NextResponse.json({
      success: true,
      newTier: newPlan,
      pendingTier: null,
      effectiveAt: null,
      subscriptionStatus,
      currentBalance,
      isLocked,
      hardLocked,
    });
  } catch (error: unknown) {
    console.error("Update Plan Error:", error);
    return NextResponse.json({ error: "Plan could not be updated." }, { status: 500 });
  }
}
