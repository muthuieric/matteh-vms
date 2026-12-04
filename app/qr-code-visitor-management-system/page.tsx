import SeoLandingPage from "@/components/SeoLandingPage";

export const metadata = {
  title: "QR Code Visitor Management System | Karibu VMS",
  description:
    "QR code visitor management with cryptographic passes. Scan-to-register, digital passes, and automated checkout.",
};

export default function Page() {
  return (
    <SeoLandingPage
      slug="qr-code-visitor-management-system"
      title="QR Code Visitor Management System"
      headline="QR Code Visitor Management"
      description="Cryptographic QR passes for secure entry."
      subheadline="Visitors scan a QR at the gate to register. Approved visitors receive a cryptographic QR pass with a 6-digit backup code."
      features={[
        "Scan-to-register QR check-in",
        "Cryptographic pass tokens (HMAC)",
        "6-digit backup pass codes",
        "Real-time pass status polling",
        "Automated gate exit scanning",
        "SMS OTP alternative method",
      ]}
      faqs={[
        {
          q: "How does QR check-in work?",
          a: "Each company has a unique QR code. Visitors scan it, fill in their details, and receive a digital pass. Guards verify and approve.",
        },
        {
          q: "What if a visitor has no smartphone?",
          a: "Guards can register walk-ins manually, or use the 6-digit pass code for checkout.",
        },
      ]}
    />
  );
}