import SeoLandingPage from "@/components/SeoLandingPage";

export const metadata = {
  title: "Visitor Management System Kenya | Karibu VMS",
  description:
    "The leading visitor management system in Kenya. QR check-in, SMS OTP, guard dashboards, and M-Pesa billing built for Kenyan facilities.",
};

export default function Page() {
  return (
    <SeoLandingPage
      slug="visitor-management-system-kenya"
      title="Visitor Management System Kenya"
      headline="Visitor Management System Built for Kenya"
      description="Karibu VMS is the #1 visitor management system in Kenya."
      subheadline="Digitize your visitor logbook with QR check-in, SMS verification, and M-Pesa billing. Trusted by offices, schools, and residential buildings across Kenya."
      features={[
        "QR code check-in at any gate or reception",
        "SMS OTP verification via Africa's Talking & Onfon",
        "Guard dashboard with offline mode",
        "Encrypted PII with AES-256-GCM",
        "Red flag / restricted visitor matching",
        "Geofencing for location-verified entry",
        "M-Pesa STK push billing via PesaPal",
        "Host arrival notifications via SMS",
        "Multi-company / multi-site support",
        "Data retention & auto-anonymization",
      ]}
      faqs={[
        {
          q: "What is a visitor management system?",
          a: "A visitor management system digitizes the process of registering, verifying, and tracking visitors at a facility. It replaces paper logbooks with QR codes, SMS, and digital passes.",
        },
        {
          q: "How much does Karibu VMS cost?",
          a: "Basic is free for up to 500 visitors/month. Premium is KES 500/month for 1,000 visitors. Overage is KES 2-3 per visitor. All billed via M-Pesa.",
        },
        {
          q: "Does it work offline?",
          a: "Yes. Guards can register and check out visitors offline using IndexedDB. Actions sync automatically when connectivity returns.",
        },
        {
          q: "Is visitor data secure?",
          a: "All PII (phone, ID, vehicle) is encrypted with AES-256-GCM. Red flag matching uses HMAC hashes without exposing raw data.",
        },
      ]}
    />
  );
}