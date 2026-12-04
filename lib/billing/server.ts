import { SupabaseClient, createClient } from "@supabase/supabase-js";
import { getPlan, calculateOverage, isTrialPlan, calculateMonthlyCharge, normalizePlan, addOneMonth } from "@/lib/billing/pricing";

export type BillingStatus =
  | "active"
  | "trial"
  | "pending_payment"
  | "locked"
  | "settled";

export function currentPeriodKey(date = new Date()): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  return `${y}-${m}`;
}

export function periodBounds(date = new Date()): { start: string; end: string } {
  const y = date.getUTCFullYear();
  const m = date.getUTCMonth();
  const start = new Date(Date.UTC(y, m, 1));
  const end = new Date(Date.UTC(y, m + 1, 1));
  return { start: start.toISOString(), end: end.toISOString() };
}

export async function getVisitorCount(
  supabase: SupabaseClient,
  companyId: string,
  periodKey?: string
): Promise<number> {
  const key = periodKey || currentPeriodKey();
  const { data } = await supabase
    .from("billing_usage")
    .select("visitor_count")
    .eq("company_id", companyId)
    .eq("period_key", key)
    .maybeSingle();
  if (data?.visitor_count != null) return data.visitor_count;

  const { start } = periodBounds();
  const { count } = await supabase
    .from("visitors")
    .select("*", { count: "exact", head: true })
    .eq("company_id", companyId)
    .gte("created_at", start);
  return count || 0;
}

export async function computeCompanyBill(
  supabase: SupabaseClient,
  companyId: string,
  planTier: string | null | undefined
): Promise<{
  status: BillingStatus;
  visitorCount: number;
  basePrice: number;
  extraVisitors: number;
  extraCharges: number;
  total: number;
  isTrial: boolean;
}> {
  const plan = getPlan(planTier);
  const visitorCount = await getVisitorCount(supabase, companyId);
  const overage = calculateOverage(planTier, visitorCount);
  const trial = isTrialPlan(planTier);

  const { data: company } = await supabase
    .from("companies")
    .select("is_locked, hard_locked, subscription_ends_at, subscription_status")
    .eq("id", companyId)
    .single();

  let status: BillingStatus = "active";
  if (trial) status = "trial";
  else if (company?.hard_locked) status = "locked";
  else if (company?.is_locked) status = "pending_payment";
  else if (
    company?.subscription_ends_at &&
    new Date(company.subscription_ends_at) < new Date()
  )
    status = "pending_payment";

  const total = trial ? 0 : plan.monthlyPrice + overage.charge;

  return {
    status,
    visitorCount,
    basePrice: plan.monthlyPrice,
    extraVisitors: overage.extra,
    extraCharges: overage.charge,
    total,
    isTrial: trial,
  };
}

export async function getCurrentBillingSummary(
  companyId: string,
  supabase: SupabaseClient
): Promise<{
  planTier: string;
  subscriptionStatus: string;
  currentBalance: number;
  visitorCount: number;
  includedVisitors: number;
  extraVisitors: number;
  basePrice: number;
  extraCharges: number;
  totalAmount: number;
  isTrial: boolean;
  isLocked: boolean;
  subscriptionEndsAt: string | null;
  billingPeriodStart: string;
  billingPeriodEnd: string;
}> {
  const { data: company } = await supabase
    .from("companies")
    .select("plan_tier, subscription_status, current_balance, is_locked, subscription_ends_at, billing_period_start, billing_period_end")
    .eq("id", companyId)
    .single();

  const planTier = company?.plan_tier || "basic";
  const normalizedTier = normalizePlan(planTier);
  const { start, end } = periodBounds();

  // Count unpaid visitors since the last successful payment (matches client)
  const { data: lastPaid } = await supabase
    .from("transactions")
    .select("created_at")
    .eq("company_id", companyId)
    .in("status", ["COMPLETED", "SUCCESS", "PAID"])
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  const countStartDate = lastPaid?.created_at || start;

  const { count } = await supabase
    .from("visitors")
    .select("*", { count: "exact", head: true })
    .eq("company_id", companyId)
    .gte("created_at", countStartDate);
  const visitorCount = count || 0;

  const charge = calculateMonthlyCharge(normalizedTier, visitorCount);
  const isTrial = isTrialPlan(normalizedTier);

  return {
    planTier: normalizedTier,
    subscriptionStatus: company?.subscription_status || "active",
    currentBalance: Number(company?.current_balance || 0),
    visitorCount,
    includedVisitors: charge.includedVisitors,
    extraVisitors: charge.extraVisitors,
    basePrice: charge.basePrice,
    extraCharges: charge.extraCharges,
    totalAmount: charge.totalAmount,
    isTrial,
    isLocked: Boolean(company?.is_locked),
    subscriptionEndsAt: company?.subscription_ends_at || null,
    billingPeriodStart: company?.billing_period_start || start,
    billingPeriodEnd: company?.billing_period_end || end,
  };
}

export function createSupabaseAdmin(): SupabaseClient {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;
  return createClient(supabaseUrl, supabaseServiceKey);
}

export async function markCompanyPaymentSuccessful(
  companyId: string,
  paidAt: string,
  amount: number
): Promise<{
  periodKey: string;
  periodStart: string;
  periodEnd: string;
} | null> {
  const supabase = createSupabaseAdmin();
  const { start, end } = periodBounds(new Date(paidAt));
  const periodKey = currentPeriodKey(new Date(paidAt));

  // Fetch current company to increment amount_paid
  const { data: currentCompany } = await supabase
    .from("companies")
    .select("amount_paid")
    .eq("id", companyId)
    .single();

  const { error } = await supabase
    .from("companies")
    .update({
      is_locked: false,
      current_balance: 0,
      subscription_status: "active",
      subscription_ends_at: addOneMonth(new Date(paidAt)).toISOString(),
      billing_period_start: start,
      billing_period_end: end,
      last_payment_at: paidAt,
      last_payment_amount: amount,
      amount_paid: Number(currentCompany?.amount_paid || 0) + amount,
      updated_at: new Date().toISOString(),
    })
    .eq("id", companyId);

  if (error) throw error;

  return { periodKey, periodStart: start, periodEnd: end };
}

export async function reconcileCompanyBilling(companyId: string): Promise<void> {
  const supabase = createSupabaseAdmin();
  const { data: company } = await supabase
    .from("companies")
    .select("plan_tier, is_locked, hard_locked, subscription_ends_at")
    .eq("id", companyId)
    .single();

  if (!company) return;

  const planTier = company.plan_tier || "basic";
  const normalizedTier = normalizePlan(planTier);
  const { start, end } = periodBounds();
  const visitorCount = await getVisitorCount(supabase, companyId, currentPeriodKey());
  const charge = calculateMonthlyCharge(normalizedTier, visitorCount);
  const isTrial = isTrialPlan(normalizedTier);

  let newBalance = 0;
  let newStatus = "active";
  let newIsLocked = false;

  if (isTrial) {
    newBalance = 0;
    newStatus = "trial";
  } else if (company.hard_locked) {
    newBalance = charge.totalAmount;
    newStatus = "locked";
    newIsLocked = true;
  } else if (company.is_locked) {
    newBalance = charge.totalAmount;
    newStatus = "pending_payment";
    newIsLocked = true;
  } else if (company.subscription_ends_at && new Date(company.subscription_ends_at) < new Date()) {
    newBalance = charge.totalAmount;
    newStatus = "pending_payment";
    newIsLocked = true;
  } else {
    newBalance = 0;
    newStatus = "active";
  }

  await supabase
    .from("companies")
    .update({
      current_balance: newBalance,
      subscription_status: newStatus,
      is_locked: newIsLocked,
      billing_period_start: start,
      billing_period_end: end,
      updated_at: new Date().toISOString(),
    })
    .eq("id", companyId);
}