import { SupabaseClient } from "@supabase/supabase-js";
import { getPlan, isTrialPlan } from "@/lib/billing/pricing";
import type { BillingQuote } from "@/lib/billing/types";

const RENEWAL_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

export class BillingQuoteError extends Error {}

/** A payment that was credited, including one that was reversed later. */
type BilledTx = {
  status: "paid" | "reversed";
  created_at: string;
  plan_code: string | null;
  base_price: number | null;
  extra_visitors: number | null;
  credited_until: string | null;
};

type OpenReversal = {
  id: string;
  reversal_debt: number;
};

export type ComputedQuote = {
  quote: BillingQuote;
  /** Reversed payments that are covered once this quote is paid. */
  settles: string[];
  /** companies.updated_at when quoted. If it has moved, the quote is out of date. */
  companyVersion: string | null;
};

function later(a: string | undefined, b: string): string {
  return a && Date.parse(a) > Date.parse(b) ? a : b;
}

/**
 * The single source of what a company owes. The billing page displays it and
 * /api/payhero/initiate charges it.
 *
 * Usage is the number of visitors actually checked in, so public pre-registrations and
 * denied entries never add to a bill.
 *
 * @param opts.planCode  buy a fixed plan from billing_plans; usage already owed is added to it
 */
export async function computeBillingQuote(
  supabase: SupabaseClient,
  companyId: string,
  opts: { planCode?: string | null } = {}
): Promise<ComputedQuote> {
  // Taken before counting. The transaction is stamped with this time, so a visitor who
  // checks in while the customer is paying falls into the next bill.
  const quotedAt = new Date();

  // Read before the payments: a payment that settles in between then changes the version.
  const { data: company, error: companyError } = await supabase
    .from("companies")
    .select(
      "created_at, updated_at, plan_tier, subscription_status, subscription_ends_at, usage_billable_from"
    )
    .eq("id", companyId)
    .single();
  if (companyError) throw companyError;

  const endsAt = company.subscription_ends_at ? new Date(company.subscription_ends_at) : null;
  const inTrialStatus = company.subscription_status === "trial";
  const onTrial = inTrialStatus && (!endsAt || endsAt > quotedAt);
  // A trial tier that has run out is billed as Basic, not as free for ever.
  const plan = getPlan(!onTrial && isTrialPlan(company.plan_tier) ? "basic" : company.plan_tier);

  const [billedResult, reversalResult] = await Promise.all([
    supabase
      .from("transactions")
      .select("status, created_at, plan_code, base_price, extra_visitors, credited_until")
      .eq("company_id", companyId)
      .or("status.eq.paid,and(status.eq.reversed,paid_at.not.is.null,reversed_at.not.is.null)")
      .order("created_at", { ascending: false })
      .limit(500),
    supabase
      .from("transactions")
      .select("id, reversal_debt")
      .eq("company_id", companyId)
      .eq("status", "reversed")
      .is("arrears_settled_by", null)
      .not("paid_at", "is", null)
      .not("reversed_at", "is", null)
      .order("created_at", { ascending: false })
      .limit(500),
  ]);
  if (billedResult.error) throw billedResult.error;
  if (reversalResult.error) throw reversalResult.error;
  const billed = (billedResult.data ?? []) as BilledTx[];
  const reversals = (reversalResult.data ?? []) as OpenReversal[];

  // Usage on a reversed bill is never counted a second time, whatever was paid or changed
  // afterwards. Its money is owed as arrears instead: reverse_payhero_payment (0015) records
  // the sum on the reversed payment.
  const arrears = Math.round(reversals.reduce((sum, tx) => sum + Number(tx.reversal_debt), 0));

  // On a plan with a monthly allowance usage is counted from the last monthly bill, or
  // each overage payment and each plan change would renew the allowance. Otherwise it is
  // counted from the last bill, or from the end of the trial or last plan change.
  const monthlyBills = billed.filter(
    (tx) => plan.monthlyPrice > 0 && tx.plan_code === plan.tier && Number(tx.base_price) > 0
  );
  const billableFrom: string =
    company.usage_billable_from ??
    (inTrialStatus && endsAt ? company.subscription_ends_at : company.created_at);
  // A monthly bill that had run out before a trial or plan change no longer matters:
  // visitors before billableFrom are not billed.
  const lastMonthly = monthlyBills[0];
  const lastMonthlyCounts =
    lastMonthly !== undefined &&
    Date.parse(lastMonthly.credited_until ?? lastMonthly.created_at) >= Date.parse(billableFrom);
  const usageFrom = lastMonthlyCounts
    ? lastMonthly.created_at
    : later(billed[0]?.created_at, billableFrom);
  const usageFromMs = Date.parse(usageFrom);

  const countVisitorsSince = async (from: string): Promise<number> => {
    const { count, error } = await supabase
      .from("visitors")
      .select("id", { count: "exact", head: true })
      .eq("company_id", companyId)
      .gte("checked_in_at", from)
      .lt("checked_in_at", quotedAt.toISOString());
    if (error) throw error;
    return count ?? 0;
  };
  const visitorCount = await countVisitorsSince(usageFrom);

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
    arrears,
    amount: 0,
    overdue: 0,
    isTrial: onTrial,
    usageFrom,
    quotedAt: quotedAt.toISOString(),
  };

  let unpaidMonth = 0;
  if (!onTrial) {
    const alreadyBilledExtras = billed
      .filter((tx) => Date.parse(tx.created_at) > usageFromMs)
      .reduce((sum, tx) => sum + Number(tx.extra_visitors ?? 0), 0);
    quote.extraVisitors = Math.max(0, visitorCount - plan.includedVisitors - alreadyBilledExtras);
    quote.extraCharges = quote.extraVisitors * plan.overageRate;

    if (plan.monthlyPrice > 0) {
      // The monthly price is due when no payment covers it, or it runs out within a week.
      const lastBase = monthlyBills.find((tx) => tx.status === "paid");
      const coveredUntil = lastBase?.credited_until
        ? Math.min(Date.parse(lastBase.credited_until), endsAt?.getTime() ?? 0)
        : 0;
      if (coveredUntil - quotedAt.getTime() <= RENEWAL_WINDOW_MS) quote.basePrice = plan.monthlyPrice;
      // Settling extra visitors on a monthly plan does not buy another month.
      else quote.months = 0;

      if (coveredUntil <= quotedAt.getTime()) {
        // Not from usageFrom: a reversed bill moves that, but did not pay for the month.
        // A paid bill of another plan counts; one for extra visitors on this plan does not.
        const lastPaid = billed.find((tx) => tx.status === "paid" && tx.plan_code !== plan.tier);
        const uncoveredFrom = later(
          new Date(coveredUntil).toISOString(),
          later(lastPaid?.created_at, billableFrom)
        );
        if ((await countVisitorsSince(uncoveredFrom)) > 0) unpaidMonth = plan.monthlyPrice;
      }
    }
  }
  quote.overdue = quote.extraCharges + quote.arrears + unpaidMonth;

  if (opts.planCode) {
    const { data: row, error: planError } = await supabase
      .from("billing_plans")
      .select("code, name, amount_kes, duration_months")
      .eq("code", opts.planCode)
      .eq("is_active", true)
      .maybeSingle();
    if (planError) throw planError;
    if (!row) throw new BillingQuoteError("Unknown billing plan.");
    if (unpaidMonth > 0) {
      throw new BillingQuoteError("Pay the month owed on the current plan before buying another plan.");
    }
    quote.planName = row.name;
    quote.planCode = row.code;
    quote.months = Number(row.duration_months);
    quote.basePrice = Math.round(Number(row.amount_kes));
  }

  quote.amount = Math.round(quote.basePrice + quote.extraCharges + quote.arrears);
  return {
    quote,
    settles: reversals.map((tx) => tx.id),
    companyVersion: company.updated_at ?? null,
  };
}
