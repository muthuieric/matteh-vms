export type PlanTier = "basic" | "premium" | "custom" | "trial" | "trial_1" | "trial_2";

export type PlanConfig = {
  tier: PlanTier;
  name: string;
  monthlyPrice: number;
  includedVisitors: number;
  overageRate: number;
  /** Length of the free period; 0 for plans that are not trials. */
  trialMonths: number;
};

/** The only place plan prices are written. Everything else reads a BillingQuote. */
const PLANS: Record<PlanTier, PlanConfig> = {
  basic: { tier: "basic", name: "Basic", monthlyPrice: 0, includedVisitors: 0, overageRate: 3, trialMonths: 0 },
  premium: { tier: "premium", name: "Premium", monthlyPrice: 500, includedVisitors: 1000, overageRate: 3, trialMonths: 0 },
  custom: { tier: "custom", name: "Custom", monthlyPrice: 0, includedVisitors: 0, overageRate: 0, trialMonths: 0 },
  trial: { tier: "trial", name: "Trial", monthlyPrice: 0, includedVisitors: 1000, overageRate: 0, trialMonths: 1 },
  trial_1: { tier: "trial_1", name: "1-Month Trial", monthlyPrice: 0, includedVisitors: 1000, overageRate: 0, trialMonths: 1 },
  trial_2: { tier: "trial_2", name: "2-Month Trial", monthlyPrice: 0, includedVisitors: 1000, overageRate: 0, trialMonths: 2 },
};

export function normalizePlan(tier: unknown): PlanTier {
  const v = typeof tier === "string" ? tier.toLowerCase().trim() : "";
  return Object.hasOwn(PLANS, v) ? (v as PlanTier) : "basic";
}

export function isPlanTier(tier: unknown): tier is PlanTier {
  return typeof tier === "string" && Object.hasOwn(PLANS, tier);
}

export function getPlan(tier: unknown): PlanConfig {
  return PLANS[normalizePlan(tier)];
}

export function isTrialPlan(tier: unknown): boolean {
  return getPlan(tier).trialMonths > 0;
}

/** Adds calendar months in UTC, clamping to the last day (31 Jan + 1 month = 28/29 Feb). */
export function addMonths(date: Date, months: number): Date {
  const d = new Date(date);
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + months);
  const lastDay = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, lastDay));
  return d;
}

export function canChooseVerificationMethod(tier: unknown): boolean {
  const { tier: t } = getPlan(tier);
  return t === "premium" || t === "custom";
}
