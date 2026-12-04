import SeoLandingPage from "@/components/SeoLandingPage";

export const metadata = {
  title: "Visitor Management System Nairobi | Karibu VMS",
  description:
    "Visitor management for Nairobi offices, residential buildings, and schools. QR check-in, SMS OTP, and M-Pesa billing.",
};

export default function Page() {
  return (
    <SeoLandingPage
      slug="visitor-management-system-nairobi"
      title="Visitor Management System Nairobi"
      headline="Visitor Management for Nairobi Facilities"
      description="Karibu VMS serves Nairobi's offices, apartments, and schools."
      subheadline="From Westlands to Kilimani, Nairobi facilities trust Karibu VMS to manage visitors securely with QR check-in and SMS verification."
      features={[
        "QR check-in for Nairobi office receptions",
        "SMS OTP verification",
        "Guard dashboard with offline support",
        "Apartment / residential building support",
        "M-Pesa billing",
        "Encrypted visitor data",
      ]}
      faqs={[
        {
          q: "Is Karibu VMS suitable for Nairobi apartments?",
          a: "Yes. Our host/tenant terminology and department/house labels are fully customizable for residential buildings.",
        },
        {
          q: "Can guards use it offline in basement parking?",
          a: "Yes. The guard dashboard caches visitors locally and syncs when back online.",
        },
      ]}
    />
  );
}