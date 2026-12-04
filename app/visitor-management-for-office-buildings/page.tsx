import SeoLandingPage from "@/components/SeoLandingPage";

export const metadata = {
  title: "Visitor Management for Office Buildings | Karibu VMS",
  description:
    "Multi-tenant office building visitor management. Department/host sync, guard gate assignment, and centralized admin.",
};

export default function Page() {
  return (
    <SeoLandingPage
      slug="visitor-management-for-office-buildings"
      title="Visitor Management for Office Buildings"
      headline="Visitor Management for Office Buildings"
      description="Multi-tenant office building visitor management."
      subheadline="Manage multiple departments, hosts, and gates from one dashboard. Each tenant sees only their visitors."
      features={[
        "Multi-department / multi-tenant support",
        "Gate-scoped guard views",
        "Host pre-registration portal",
        "Custom terminology (Department/Host or Unit/Tenant)",
        "Centralized superadmin oversight",
        "Per-company billing & isolation",
      ]}
      faqs={[
        {
          q: "Can each office have its own admin?",
          a: "Yes. Each company/office gets its own admin account with isolated data. Superadmins oversee all.",
        },
        {
          q: "Can guards be assigned to specific gates?",
          a: "Yes. Guards are linked to a gate_id and only see visitors for their assigned entrance.",
        },
      ]}
    />
  );
}