import Link from "next/link";
import { Check, ArrowRight } from "lucide-react";

const plans = [
  {
    name: "Basic",
    price: "Free",
    period: "",
    desc: "For small offices getting started",
    features: [
      "500 visitors/month",
      "QR check-in",
      "Guard dashboard",
      "Host notifications",
      "Basic reports",
      "KES 2/visitor overage",
    ],
    cta: "Start Free",
    href: "/register",
    highlight: false,
  },
  {
    name: "Premium",
    price: "KES 500",
    period: "/month",
    desc: "For growing facilities",
    features: [
      "1,000 visitors/month",
      "Everything in Basic",
      "SMS OTP verification",
      "Advanced red flags",
      "Geofencing",
      "Audit logs",
      "Priority support",
      "KES 3/visitor overage",
    ],
    cta: "Go Premium",
    href: "/register",
    highlight: true,
  },
  {
    name: "Custom",
    price: "Let's Talk",
    period: "",
    desc: "For enterprise & multi-site",
    features: [
      "Unlimited visitors",
      "Everything in Premium",
      "PMS integration",
      "Custom branding",
      "SLA guarantee",
      "Dedicated support",
      "Custom onboarding",
    ],
    cta: "Contact Us",
    href: "/support",
    highlight: false,
  },
];

const comparison = [
  ["Visitors included", "500/mo", "1,000/mo", "Unlimited"],
  ["Overage rate", "KES 2", "KES 3", "Custom"],
  ["QR check-in", "✓", "✓", "✓"],
  ["SMS OTP", "—", "✓", "✓"],
  ["Red flags", "Basic", "Advanced", "Advanced"],
  ["Geofencing", "—", "✓", "✓"],
  ["Audit logs", "—", "✓", "✓"],
  ["Offline mode", "✓", "✓", "✓"],
  ["PMS sync", "—", "—", "✓"],
  ["Support", "Email", "Priority", "Dedicated"],
];

export default function PricingPage() {
  return (
    <div className="min-h-screen bg-zinc-50">
      <header className="border-b border-zinc-200 bg-white/80 backdrop-blur-sm sticky top-0 z-10">
        <div className="max-w-6xl mx-auto px-4 py-4 flex items-center justify-between">
          <Link href="/" className="font-extrabold text-xl text-zinc-900">
            Karibu VMS
          </Link>
          <Link
            href="/features"
            className="text-sm font-medium text-blue-600 hover:underline"
          >
            View Features →
          </Link>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 py-12 space-y-12">
        <div className="text-center space-y-4">
          <h1 className="text-4xl font-black text-zinc-900">
            Simple, Transparent Pricing
          </h1>
          <p className="text-zinc-500 text-lg max-w-2xl mx-auto">
            Pay only for what you use. All plans include M-Pesa billing.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {plans.map((plan) => (
            <div
              key={plan.name}
              className={`rounded-2xl p-6 flex flex-col ${
                plan.highlight
                  ? "bg-zinc-900 text-white shadow-2xl ring-2 ring-indigo-500"
                  : "bg-white border border-zinc-200 shadow-sm"
              }`}
            >
              {plan.highlight && (
                <span className="text-xs font-bold uppercase tracking-wider text-indigo-400 mb-2">
                  Most Popular
                </span>
              )}
              <h2 className="text-xl font-bold mb-1">{plan.name}</h2>
              <p
                className={`text-sm mb-4 ${
                  plan.highlight ? "text-zinc-400" : "text-zinc-500"
                }`}
              >
                {plan.desc}
              </p>
              <div className="mb-6">
                <span className="text-3xl font-black">{plan.price}</span>
                <span
                  className={`text-sm ${
                    plan.highlight ? "text-zinc-400" : "text-zinc-500"
                  }`}
                >
                  {plan.period}
                </span>
              </div>
              <ul className="space-y-2 mb-6 flex-1">
                {plan.features.map((f) => (
                  <li key={f} className="flex items-start gap-2 text-sm">
                    <Check
                      className={`w-4 h-4 shrink-0 mt-0.5 ${
                        plan.highlight ? "text-indigo-400" : "text-green-600"
                      }`}
                    />
                    <span
                      className={
                        plan.highlight ? "text-zinc-300" : "text-zinc-700"
                      }
                    >
                      {f}
                    </span>
                  </li>
                ))}
              </ul>
              <Link
                href={plan.href}
                className={`inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg font-bold text-sm transition-colors ${
                  plan.highlight
                    ? "bg-indigo-600 text-white hover:bg-indigo-700"
                    : "bg-zinc-900 text-white hover:bg-zinc-800"
                }`}
              >
                {plan.cta} <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          ))}
        </div>

        <div className="bg-white rounded-2xl border border-zinc-200 shadow-sm overflow-hidden">
          <h2 className="text-xl font-bold p-6 border-b border-zinc-200">
            Full Comparison
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-zinc-50">
                <tr>
                  <th className="text-left p-4 font-semibold text-zinc-600">
                    Feature
                  </th>
                  <th className="text-center p-4 font-semibold text-zinc-600">
                    Basic
                  </th>
                  <th className="text-center p-4 font-semibold text-zinc-600">
                    Premium
                  </th>
                  <th className="text-center p-4 font-semibold text-zinc-600">
                    Custom
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {comparison.map((row) => (
                  <tr key={row[0]}>
                    <td className="p-4 text-zinc-700">{row[0]}</td>
                    <td className="p-4 text-center text-zinc-600">{row[1]}</td>
                    <td className="p-4 text-center text-zinc-600">{row[2]}</td>
                    <td className="p-4 text-center text-zinc-600">{row[3]}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <p className="text-center text-sm text-zinc-500">
          All prices in Kenyan Shillings (KES). Overage billed monthly via M-Pesa
          STK Push.
        </p>
      </main>
    </div>
  );
}