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
 * settles (0015) or a super admin grants a trial, and a trial never shortens it.
 *
 * Usage that is not paid yet is priced at the current plan, so the change waits until it is
 * paid. This also applies to a super admin. Usage from now on is billed on the new plan.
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
      .select("plan_tier, is_locked, hard_locked, subscription_status, subscription_ends_at")
      .eq("id", companyId)
      .is("deleted_at", null)
      .maybeSingle();
    if (fetchError) throw fetchError;
    if (!company) return NextResponse.json({ error: "Company not found" }, { status: 404 });
    if (company.is_locked || company.hard_locked) {
      return NextResponse.json(
        { error: "Settle outstanding balance / unlock company before changing plan." },
        { status: 403 }
      );
    }

    const { quote, companyVersion } = await computeBillingQuote(supabaseAdmin, companyId);
    if (quote.overdue > 0) {
      return NextResponse.json(
        {
          error: `Pay the KES ${quote.overdue.toLocaleString("en-KE")} owed on the current plan before changing it.`,
          code: "usage_unpaid",
          quote,
        },
        { status: 409 }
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

    const currentEnd = company.subscription_ends_at ? new Date(company.subscription_ends_at) : null;
    const trialRunning =
      company.subscription_status === "trial" && currentEnd !== null && currentEnd > now;

    let subscriptionStatus = company.subscription_status;
    // Nothing is owed up to the quote. A running trial stays free until it ends.
    update.usage_billable_from = trialRunning ? company.subscription_ends_at : quote.quotedAt;
    if (trial) {
      const trialEnd = addMonths(now, getPlan(planTier).trialMonths);
      const end = (currentEnd && currentEnd > trialEnd ? currentEnd : trialEnd).toISOString();
      subscriptionStatus = "trial";
      update.subscription_ends_at = end;
      update.usage_billable_from = end;
      update.billing_period_start = now.toISOString();
      update.billing_period_end = end;
    } else if (planTier === "custom") {
      subscriptionStatus = "paid";
    }
    update.subscription_status = subscriptionStatus;

    await requireAudit(supabaseAdmin, {
      company_id: companyId,
      actor_id: ctx.userId,
      actor_role: ctx.role,
      action: "COMPANY_PLAN_CHANGED",
      resource_type: "company",
      resource_id: companyId,
      metadata: { from: company.plan_tier, to: planTier },
    });

    // Applies only if no payment, reversal or other change came in since the quote.
    const change = supabaseAdmin.from("companies").update(update).eq("id", companyId);
    const { data: changed, error: updateError } = await (
      companyVersion === null
        ? change.is("updated_at", null)
        : change.eq("updated_at", companyVersion)
    ).select("id");
    if (updateError) throw updateError;
    if (!changed?.length) {
      return NextResponse.json(
        { error: "The account changed in the meantime. Please try again.", code: "account_changed" },
        { status: 409 }
      );
    }

    return NextResponse.json({ success: true, newTier: planTier, subscriptionStatus });
  } catch (error) {
    return apiErrorResponse(error, "Plan could not be updated.");
  }
}
