import { SupabaseClient } from "@supabase/supabase-js";
import { getPlan, isTrialPlan, type PlanTier } from "@/lib/billing/pricing";
import type { BillingQuote } from "@/lib/billing/types";

const RENEWAL_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

export class BillingQuoteError extends Error {}

type PaidTx = {
  created_at: string;
  plan_code: string | null;
  base_price: number | null;
  extra_visitors: number | null;
  credited_until: string | null;
};

/**
 * The single source of what a company owes. The billing page displays it and
 * /api/payhero/initiate charges it.
 *
 * Usage is the number of visitors actually checked in, so public pre-registrations and
 * denied entries never add to a bill.
 *
 * @param opts.planCode  price a fixed plan from billing_plans instead of metered usage
 * @param opts.planTier  price as if the company were on this tier (plan-change preview)
 */
export async function computeBillingQuote(
  supabase: SupabaseClient,
  companyId: string,
  opts: { planCode?: string | null; planTier?: PlanTier } = {}
): Promise<BillingQuote> {
  // Taken before counting. The transaction is stamped with this time, so a visitor who
  // checks in while the customer is paying falls into the next bill.
  const quotedAt = new Date();

  const { data: company, error: companyError } = await supabase
    .from("companies")
    .select("created_at, plan_tier, subscription_status, subscription_ends_at, usage_billable_from")
    .eq("id", companyId)
    .single();
  if (companyError) throw companyError;

  const endsAt = company.subscription_ends_at ? new Date(company.subscription_ends_at) : null;
  const requestedTier = opts.planTier ?? company.plan_tier;
  const onTrial =
    (opts.planTier ? isTrialPlan(opts.planTier) : company.subscription_status === "trial") &&
    (opts.planTier !== undefined || !endsAt || endsAt > quotedAt);
  // A trial tier that has run out is billed as Basic, not as free for ever.
  const plan = getPlan(!onTrial && isTrialPlan(requestedTier) ? "basic" : requestedTier);

  const { data: paidRows, error: paidError } = await supabase
    .from("transactions")
    .select("created_at, plan_code, base_price, extra_visitors, credited_until")
    .eq("company_id", companyId)
    .eq("status", "paid")
    .order("created_at", { ascending: false })
    .limit(500);
  if (paidError) throw paidError;
  const paid = (paidRows ?? []) as PaidTx[];

  // Usage is counted from the last payment. On a plan with a monthly allowance it is
  // counted from the last monthly payment, or each overage payment would renew it.
  const lastBase = paid.find((tx) => tx.plan_code === plan.tier && Number(tx.base_price) > 0);
  const anchor = (plan.monthlyPrice > 0 ? lastBase : undefined) ?? paid[0];
  const firstUsage =
    company.usage_billable_from ??
    (company.subscription_status === "trial" && endsAt
      ? company.subscription_ends_at
      : company.created_at);
  const usageFrom: string = anchor?.created_at ?? firstUsage;

  const { count, error: countError } = await supabase
    .from("visitors")
    .select("id", { count: "exact", head: true })
    .eq("company_id", companyId)
    .gte("checked_in_at", usageFrom)
    .lt("checked_in_at", quotedAt.toISOString());
  if (countError) throw countError;
  const visitorCount = count ?? 0;

  const quote: BillingQuote = {
    planTier: plan.tier,
    planName: plan.name,
    planCode: plan.tier,
    months: 1,
    currency: "KES",
    visitorCount,
    includedVisitors: plan.includedVisitors,
    extraVisitors: 0,
    unitRate: plan.overageRate,
    basePrice: 0,
    extraCharges: 0,
    amount: 0,
    isTrial: onTrial,
    usageFrom,
    quotedAt: quotedAt.toISOString(),
  };

  if (opts.planCode) {
    const { data: row, error: planError } = await supabase
      .from("billing_plans")
      .select("code, name, amount_kes, duration_months")
      .eq("code", opts.planCode)
      .eq("is_active", true)
      .maybeSingle();
    if (planError) throw planError;
    if (!row) throw new BillingQuoteError("Unknown billing plan.");
    const amount = Math.round(Number(row.amount_kes));
    return {
      ...quote,
      planName: row.name,
      planCode: row.code,
      months: Number(row.duration_months),
      basePrice: amount,
      amount,
    };
  }

  if (onTrial) return quote;

  const alreadyPaidExtras = paid
    .filter((tx) => anchor && tx.created_at > anchor.created_at)
    .reduce((sum, tx) => sum + Number(tx.extra_visitors ?? 0), 0);
  quote.extraVisitors = Math.max(0, visitorCount - plan.includedVisitors - alreadyPaidExtras);
  quote.extraCharges = quote.extraVisitors * plan.overageRate;

  // The monthly price is due when no payment covers it, or it runs out within a week.
  const coveredUntil = lastBase?.credited_until
    ? Math.min(Date.parse(lastBase.credited_until), endsAt?.getTime() ?? 0)
    : 0;
  if (coveredUntil - quotedAt.getTime() <= RENEWAL_WINDOW_MS) quote.basePrice = plan.monthlyPrice;
  // Settling extra visitors on a monthly plan does not buy another month.
  if (plan.monthlyPrice > 0 && quote.basePrice === 0) quote.months = 0;

  quote.amount = Math.round(quote.basePrice + quote.extraCharges);
  return quote;
}
