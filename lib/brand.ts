export const BRAND_NAME = "Matteh VMS";
export const BRAND_TAGLINE = "Security & Visitor Management";
export const BRAND_DOMAIN = "https://matteh-vms.co.ke";
/** The one support number, for calls and WhatsApp. */
export const BRAND_SUPPORT_PHONE = "+254717691117";
export const BRAND_SUPPORT_PHONE_LABEL = "+254 717 691 117";
export const BRAND_SUPPORT_WHATSAPP = BRAND_SUPPORT_PHONE.slice(1);

export const PRICING_SUMMARY = {
  basic: {
    name: "Basic",
    monthlyPriceLabel: "Free",
    includedVisitorsLabel: "0 included visitors",
    overageLabel: "KES 3 / visitor",
  },
  premium: {
    name: "Premium",
    monthlyPriceLabel: "KES 500",
    periodLabel: "/month",
    includedVisitorsLabel: "1,000 visitors/month",
    overageLabel: "KES 3 / extra visitor",
  },
  custom: {
    name: "Custom",
    monthlyPriceLabel: "Custom",
    includedVisitorsLabel: "Unlimited visitors",
    overageLabel: "Custom volume rate",
  },
} as const;
