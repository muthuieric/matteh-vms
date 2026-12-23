import { Ban, Check, Clock, Undo2, XCircle } from "lucide-react";
import type { BadgeTone } from "@/components/ui/list-tools";
import type { PaymentStatus } from "@/lib/billing/types";

/** What each payment status means for the person who paid, and what to do next. */
export const PAYMENT_STATUS: Record<
  PaymentStatus,
  { label: string; next: string; tone: BadgeTone; icon: typeof Clock }
> = {
  pending: {
    label: "Waiting for M-Pesa",
    next: "Enter your PIN if the prompt is still on your phone, then check again. Do not pay twice.",
    tone: "waiting",
    icon: Clock,
  },
  paid: { label: "Paid", next: "Nothing more to do.", tone: "good", icon: Check },
  failed: {
    label: "Failed",
    next: "It did not go through. You can pay again. If M-Pesa sent you a receipt for it, contact support first.",
    tone: "bad",
    icon: XCircle,
  },
  cancelled: {
    label: "Cancelled",
    next: "The prompt was closed or ran out of time. You can pay again.",
    tone: "neutral",
    icon: Ban,
  },
  reversed: {
    label: "Reversed",
    next: "M-Pesa took this payment back. Check in Billing what is due now, or contact support.",
    tone: "bad",
    icon: Undo2,
  },
};
