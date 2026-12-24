/** The one price, in KES, for each visitor who is checked in. Nothing else states it. */
export const PRICE_PER_VISITOR = 3;

const OLD_PLANS = ["premium", "custom"];

/**
 * A company still on a plan from before the single price. It is not billed until migration 0017
 * moves it, because its old plan covered visitors that would otherwise be charged afterwards.
 */
export function isOnOldPlan(planTier: unknown): boolean {
  return typeof planTier === "string" && OLD_PLANS.includes(planTier.trim().toLowerCase());
}
