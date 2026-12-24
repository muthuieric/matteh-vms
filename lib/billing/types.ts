/** Shared by the server and the billing page. No server imports here. */
export type BillingQuote = {
  currency: "KES";
  /** Checked in since `usageFrom`. */
  visitorCount: number;
  /** Those that are charged: none during a trial. */
  billableVisitors: number;
  unitRate: number;
  /** Usage that was paid once, then lost its payment to a reversal. */
  arrears: number;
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
