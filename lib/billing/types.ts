/** Shared by the server and the billing page. No server imports here. */
export type BillingQuote = {
  planTier: string;
  planName: string;
  /** Tier name, or a billing_plans code for a fixed plan. Stored on the transaction. */
  planCode: string;
  months: number;
  currency: "KES";
  visitorCount: number;
  includedVisitors: number;
  extraVisitors: number;
  unitRate: number;
  basePrice: number;
  extraCharges: number;
  /** Whole KES: exactly what M-Pesa is asked to charge. */
  amount: number;
  isTrial: boolean;
  usageFrom: string;
  quotedAt: string;
};

export type PaymentStatus = "pending" | "paid" | "failed" | "cancelled" | "reversed";

export type BillingTransaction = {
  id: string;
  created_at: string;
  amount: number;
  status: PaymentStatus;
  tracking_id: string | null;
  mpesa_receipt_number: string | null;
};

export type BillingOverview = {
  quote: BillingQuote;
  subscriptionStatus: string | null;
  subscriptionEndsAt: string | null;
  isLocked: boolean;
  totalPaid: number;
  transactions: BillingTransaction[];
};
