import Link from "next/link";
import { CheckCircle2, ArrowRight } from "lucide-react";

export type SeoFaq = { q: string; a: string };

export type SeoLandingProps = {
  title: string;
  description: string;
  headline: string;
  subheadline: string;
  features: string[];
  faqs: SeoFaq[];
  slug: string;
};

export default function SeoLandingPage({
  description,
  headline,
  subheadline,
  features,
  faqs,
  slug,
}: SeoLandingProps) {
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: "Karibu VMS",
    applicationCategory: "BusinessApplication",
    operatingSystem: "Web",
    description,
    url: `https://karibuvms.co.ke/${slug}`,
    offers: {
      "@type": "Offer",
      price: "0",
      priceCurrency: "KES",
    },
  };

  const faqLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqs.map((f) => ({
      "@type": "Question",
      name: f.q,
      acceptedAnswer: { "@type": "Answer", text: f.a },
    })),
  };

  return (
    <div className="min-h-screen bg-zinc-50">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqLd) }}
      />

      <header className="border-b border-zinc-200 bg-white/80 backdrop-blur-sm sticky top-0 z-10">
        <div className="max-w-6xl mx-auto px-4 py-4 flex items-center justify-between">
          <Link href="/" className="font-extrabold text-xl text-zinc-900">
            Karibu VMS
          </Link>
          <Link
            href="/register"
            className="text-sm font-bold bg-zinc-900 text-white px-4 py-2 rounded-lg hover:bg-zinc-800"
          >
            Get Started
          </Link>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-4 py-12 space-y-12">
        <section className="text-center space-y-4">
          <h1 className="text-4xl font-black text-zinc-900">{headline}</h1>
          <p className="text-zinc-500 text-lg max-w-2xl mx-auto">
            {subheadline}
          </p>
          <Link
            href="/register"
            className="inline-flex items-center gap-2 bg-zinc-900 text-white px-6 py-3 rounded-xl font-bold hover:bg-zinc-800 transition-colors"
          >
            Start Free Trial <ArrowRight className="w-4 h-4" />
          </Link>
        </section>

        <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {features.map((f) => (
            <div
              key={f}
              className="flex items-start gap-3 bg-white rounded-xl p-4 border border-zinc-200"
            >
              <CheckCircle2 className="w-5 h-5 text-green-600 shrink-0 mt-0.5" />
              <span className="text-zinc-700">{f}</span>
            </div>
          ))}
        </section>

        <section className="space-y-6">
          <h2 className="text-2xl font-bold text-zinc-900">
            Frequently Asked Questions
          </h2>
          <div className="space-y-3">
            {faqs.map((f) => (
              <div
                key={f.q}
                className="bg-white rounded-xl p-5 border border-zinc-200"
              >
                <h3 className="font-bold text-zinc-900 mb-2">{f.q}</h3>
                <p className="text-zinc-600 text-sm">{f.a}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="text-center py-8">
          <Link
            href="/pricing"
            className="text-blue-600 font-medium hover:underline"
          >
            View all pricing plans →
          </Link>
        </section>
      </main>
    </div>
  );
}