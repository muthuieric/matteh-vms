import { SupabaseClient } from "@supabase/supabase-js";
import { isOnOldPlan, PRICE_PER_VISITOR } from "@/lib/billing/pricing";
import type { BillingQuote } from "@/lib/billing/types";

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
 * Usage is the number of visitors actually checked in, so registrations that never led to
 * entry and denied entries never add to a bill.
 */
export async function computeBillingQuote(
  supabase: SupabaseClient,
  companyId: string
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

  const [lastBillResult, reversalResult] = await Promise.all([
    // A payment that was credited, including one that was reversed later.
    supabase
      .from("transactions")
      .select("created_at")
      .eq("company_id", companyId)
      .or("status.eq.paid,and(status.eq.reversed,paid_at.not.is.null,reversed_at.not.is.null)")
      .order("created_at", { ascending: false })
      .limit(1),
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
  if (lastBillResult.error) throw lastBillResult.error;
  if (reversalResult.error) throw reversalResult.error;
  const lastBill = lastBillResult.data?.[0] as { created_at: string } | undefined;
  const reversals = (reversalResult.data ?? []) as OpenReversal[];

  // Usage on a reversed bill is never counted a second time, whatever was paid or changed
  // afterwards. Its money is owed as arrears instead: reverse_payhero_payment (0015) records
  // the sum on the reversed payment.
  const arrears = Math.round(reversals.reduce((sum, tx) => sum + Number(tx.reversal_debt), 0));

  // Counted from the last bill, or from the end of the trial or of an old plan.
  const billableFrom: string =
    company.usage_billable_from ??
    (inTrialStatus && endsAt ? company.subscription_ends_at : company.created_at);
  const usageFrom = later(lastBill?.created_at, billableFrom);

  const { count, error: countError } = await supabase
    .from("visitors")
    .select("id", { count: "exact", head: true })
    .eq("company_id", companyId)
    .gte("checked_in_at", usageFrom)
    .lt("checked_in_at", quotedAt.toISOString());
  if (countError) throw countError;
  const visitorCount = count ?? 0;

  const onOldPlan = isOnOldPlan(company.plan_tier);
  if (onOldPlan) {
    console.warn(`Company ${companyId} is on an old plan and is not billed. Run migration 0017.`);
  }
  const billableVisitors = onTrial || onOldPlan ? 0 : visitorCount;

  return {
    quote: {
      currency: "KES",
      visitorCount,
      billableVisitors,
      unitRate: PRICE_PER_VISITOR,
      arrears,
      amount: billableVisitors * PRICE_PER_VISITOR + arrears,
      isTrial: onTrial,
      usageFrom,
      quotedAt: quotedAt.toISOString(),
    },
    settles: reversals.map((tx) => tx.id),
    companyVersion: company.updated_at ?? null,
  };
}
