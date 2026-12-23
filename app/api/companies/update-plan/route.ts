import { NextResponse } from "next/server";
import { requireRequestAuth, assertCompanyAccess, apiErrorResponse } from "@/lib/api-auth";
import { requireAudit } from "@/lib/audit-log";
import { computeBillingQuote } from "@/lib/billing/server";
import { addMonths, canChooseVerificationMethod, getPlan, isPlanTier, isTrialPlan } from "@/lib/billing/pricing";
import { isUuid } from "@/lib/validation";

/**
 * Changes a company's plan tier.
 *
 * It never touches time already paid for: subscription_ends_at only moves when a payment
 * settles (0010) or a super admin grants a trial, and a trial never shortens it.
 */
export async function POST(request: Request) {
  try {
    const { ctx, supabaseAdmin } = await requireRequestAuth(request, {
      allowLockedCompany: true,
      roles: ["company_admin", "super_admin"],
    });

    const { companyId, planTier } = await request.json();
    if (!isUuid(companyId)) return NextResponse.json({ error: "Invalid company ID" }, { status: 400 });
    if (!isPlanTier(planTier)) return NextResponse.json({ error: "Unknown plan" }, { status: 400 });
    assertCompanyAccess(ctx, companyId);

    const trial = isTrialPlan(planTier);
    if ((trial || planTier === "custom") && ctx.role !== "super_admin") {
      return NextResponse.json({ error: "Unauthorized request." }, { status: 403 });
    }

    const { data: company, error: fetchError } = await supabaseAdmin
      .from("companies")
      .select("plan_tier, current_balance, is_locked, hard_locked, subscription_status, subscription_ends_at")
      .eq("id", companyId)
      .is("deleted_at", null)
      .maybeSingle();
    if (fetchError) throw fetchError;
    if (!company) return NextResponse.json({ error: "Company not found" }, { status: 404 });
    if (company.is_locked || company.hard_locked || Number(company.current_balance || 0) > 0) {
      return NextResponse.json(
        { error: "Settle outstanding balance / unlock company before changing plan." },
        { status: 403 }
      );
    }

    const now = new Date();
    const update: Record<string, unknown> = {
      plan_tier: planTier,
      pending_plan_tier: null,
      pending_plan_effective_at: null,
      updated_at: now.toISOString(),
    };
    if (canChooseVerificationMethod(planTier)) update.visitor_verification_method = "qr_pass";

    let subscriptionStatus = company.subscription_status;
    let currentBalance = 0;
    if (trial) {
      const trialEnd = addMonths(now, getPlan(planTier).trialMonths);
      const currentEnd = company.subscription_ends_at ? new Date(company.subscription_ends_at) : null;
      const end = (currentEnd && currentEnd > trialEnd ? currentEnd : trialEnd).toISOString();
      subscriptionStatus = "trial";
      update.subscription_ends_at = end;
      update.billing_period_start = now.toISOString();
      update.billing_period_end = end;
    } else {
      const quote = await computeBillingQuote(supabaseAdmin, companyId, { planTier });
      currentBalance = quote.amount;
      if (planTier === "custom") subscriptionStatus = "paid";
    }
    update.subscription_status = subscriptionStatus;
    update.current_balance = currentBalance;

    await requireAudit(supabaseAdmin, {
      company_id: companyId,
      actor_id: ctx.userId,
      actor_role: ctx.role,
      action: "COMPANY_PLAN_CHANGED",
      resource_type: "company",
      resource_id: companyId,
      metadata: { from: company.plan_tier, to: planTier },
    });

    const { error: updateError } = await supabaseAdmin.from("companies").update(update).eq("id", companyId);
    if (updateError) throw updateError;

    return NextResponse.json({ success: true, newTier: planTier, subscriptionStatus, currentBalance });
  } catch (error) {
    return apiErrorResponse(error, "Plan could not be updated.");
  }
}
