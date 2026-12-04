export type PlanTier = "basic" | "premium" | "custom" | "trial" | "trial_1" | "trial_2";

export type PlanConfig = {
  tier: PlanTier;
  name: string;
  monthlyPrice: number;
  includedVisitors: number;
  overageRate: number;
  isTrial: boolean;
};

const PLANS: Record<PlanTier, PlanConfig> = {
  basic: {
    tier: "basic",
    name: "Basic",
    monthlyPrice: 0,
    includedVisitors: 500,
    overageRate: 2,
    isTrial: false,
  },
  premium: {
    tier: "premium",
    name: "Premium",
    monthlyPrice: 500,
    includedVisitors: 1000,
    overageRate: 3,
    isTrial: false,
  },
  custom: {
    tier: "custom",
    name: "Custom",
    monthlyPrice: 0,
    includedVisitors: 0,
    overageRate: 0,
    isTrial: false,
  },
  trial: {
    tier: "trial",
    name: "Trial",
    monthlyPrice: 0,
    includedVisitors: 1000,
    overageRate: 0,
    isTrial: true,
  },
  trial_1: {
    tier: "trial_1",
    name: "1-Month Trial",
    monthlyPrice: 0,
    includedVisitors: 1000,
    overageRate: 0,
    isTrial: true,
  },
  trial_2: {
    tier: "trial_2",
    name: "2-Month Trial",
    monthlyPrice: 0,
    includedVisitors: 1000,
    overageRate: 0,
    isTrial: true,
  },
};

export function getPlan(tier: string | null | undefined): PlanConfig {
  const key = (tier || "basic").toLowerCase() as PlanTier;
  return PLANS[key] || PLANS.basic;
}

export function isTrialPlan(tier: string | null | undefined): boolean {
  return getPlan(tier).isTrial;
}

export function calculateOverage(
  tier: string | null | undefined,
  visitorCount: number
): { included: number; extra: number; charge: number } {
  const plan = getPlan(tier);
  const extra = Math.max(0, visitorCount - plan.includedVisitors);
  const charge = plan.isTrial ? 0 : extra * plan.overageRate;
  return { included: plan.includedVisitors, extra, charge };
}

export function calculateMonthlyCharge(
  tier: string | null | undefined,
  visitorCount: number
): { basePrice: number; includedVisitors: number; extraVisitors: number; extraCharges: number; totalAmount: number } {
  const plan = getPlan(tier);
  const extra = Math.max(0, visitorCount - plan.includedVisitors);
  const extraCharges = plan.isTrial ? 0 : extra * plan.overageRate;
  const totalAmount = plan.monthlyPrice + extraCharges;
  return {
    basePrice: plan.monthlyPrice,
    includedVisitors: plan.includedVisitors,
    extraVisitors: extra,
    extraCharges,
    totalAmount,
  };
}

export function addOneMonth(date: Date): Date {
  const d = new Date(date);
  d.setMonth(d.getMonth() + 1);
  return d;
}

export function normalizePlan(tier: string): string {
  const v = (tier || "").toLowerCase().trim();
  if (["basic", "premium", "custom", "trial", "trial_1", "trial_2"].includes(v)) return v;
  return "basic";
}

export function canChooseVerificationMethod(tier: string): boolean {
  const plan = getPlan(tier);
  return plan.tier === "premium" || plan.tier === "custom";
}