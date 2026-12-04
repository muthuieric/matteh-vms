import SeoLandingPage from "@/components/SeoLandingPage";

export const metadata = {
  title: "Digital Visitor Logbook Kenya | Karibu VMS",
  description:
    "Replace your paper visitor logbook with a digital one. QR passes, SMS OTP, and encrypted records for Kenyan facilities.",
};

export default function Page() {
  return (
    <SeoLandingPage
      slug="digital-visitor-logbook-kenya"
      title="Digital Visitor Logbook Kenya"
      headline="Replace Your Paper Visitor Logbook"
      description="Go digital with Karibu VMS."
      subheadline="No more lost logbooks or unreadable handwriting. Every visitor is recorded digitally with timestamps, photos, and encrypted PII."
      features={[
        "Digital record of every visitor",
        "Photo capture & compression",
        "Timestamped check-in/out",
        "Searchable visitor history",
        "Encrypted PII storage",
        "Export-ready audit logs",
      ]}
      faqs={[
        {
          q: "How is this better than a paper logbook?",
          a: "Digital records are searchable, encrypted, timestamped, and cannot be lost or tampered with. Photos and IDs are attached to each visit.",
        },
        {
          q: "Can I keep old records?",
          a: "Yes. Configurable retention policies anonymize PII after a set period (default 180 days) while keeping the visit record.",
        },
      ]}
    />
  );
}