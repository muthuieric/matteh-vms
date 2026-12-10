export const BRAND_NAME = "matteh-vms";
export const BRAND_TAGLINE = "Security & Visitor Management";
export const BRAND_EMAIL_FROM = "matteh-vms <onboarding@resend.dev>";
export const BRAND_DOMAIN = "https://matteh-vms.co.ke";
export const BRAND_SUPPORT_WHATSAPP = "254706123513";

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
