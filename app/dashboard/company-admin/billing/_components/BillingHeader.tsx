import { Calendar, Users, Wallet } from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
import { Stat } from "@/components/ui/stat";
import type { BillingQuote } from "@/lib/billing/types";

interface BillingHeaderProps {
  quote: BillingQuote | null;
  totalPaid: number;
  formatDate: (date: Date | string) => string;
}

export function BillingHeader({ quote, totalPaid, formatDate }: BillingHeaderProps) {
  return (
    <>
      <PageHeader
        sectionLabel="Billing"
        title="Billing"
        description={
          quote
            ? `${quote.planName} plan. You pay with M-Pesa for the visitors you check in.`
            : "You pay with M-Pesa for the visitors you check in."
        }
      />
      <div className="grid grid-cols-1 gap-2.5 min-[420px]:grid-cols-3 sm:gap-4">
        <Stat
          label="Visitors to bill"
          value={quote ? quote.visitorCount.toLocaleString() : null}
          icon={Users}
        />
        <Stat label="Counted from" value={quote ? formatDate(quote.usageFrom) : null} icon={Calendar} />
        <Stat
          label="Paid so far"
          value={quote ? `KES ${totalPaid.toLocaleString()}` : null}
          icon={Wallet}
        />
      </div>
    </>
  );
}
