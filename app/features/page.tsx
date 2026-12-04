import Link from "next/link";
import {
  QrCode,
  Shield,
  Users,
  Building2,
  Bell,
  Lock,
  Globe,
  Zap,
  ArrowRight,
  BarChart3,
  FileCheck,
  MapPin,
  Smartphone,
  Database,
  LogOut,
} from "lucide-react";

const groups = [
  {
    title: "Visitor Flow",
    icon: QrCode,
    features: [
      { icon: QrCode, title: "QR Check-In", desc: "Scan-to-register at any gate" },
      { icon: Smartphone, title: "SMS OTP", desc: "Verify visitors via SMS code" },
      { icon: FileCheck, title: "Digital Passes", desc: "Cryptographic QR passes & codes" },
      { icon: Bell, title: "Host Alerts", desc: "Instant arrival notifications" },
      { icon: LogOut, title: "Self Checkout", desc: "Code or OTP exit flow" },
    ],
  },
  {
    title: "Security Operations",
    icon: Shield,
    features: [
      { icon: Shield, title: "Red Flags", desc: "Encrypted restricted visitor matching" },
      { icon: MapPin, title: "Geofencing", desc: "Location-verified check-in" },
      { icon: Lock, title: "PII Encryption", desc: "AES-256-GCM field encryption" },
      { icon: BarChart3, title: "Audit Logs", desc: "Complete access trail" },
      { icon: Globe, title: "Impossible Travel", desc: "Detects suspicious movement" },
    ],
  },
  {
    title: "Administration",
    icon: Building2,
    features: [
      { icon: Building2, title: "Multi-Company", desc: "Isolated org workspaces" },
      { icon: Users, title: "Role-Based Access", desc: "Admin, guard, host roles" },
      { icon: Database, title: "Offline-First", desc: "IndexedDB sync queue" },
      { icon: FileCheck, title: "Data Retention", desc: "Auto-anonymization policies" },
      { icon: Zap, title: "Rate Limiting", desc: "Brute-force protection" },
    ],
  },
];

export default function FeaturesPage() {
  return (
    <div className="min-h-screen bg-zinc-50">
      <header className="border-b border-zinc-200 bg-white/80 backdrop-blur-sm sticky top-0 z-10">
        <div className="max-w-6xl mx-auto px-4 py-4 flex items-center justify-between">
          <Link href="/" className="font-extrabold text-xl text-zinc-900">
            Karibu VMS
          </Link>
          <Link
            href="/pricing"
            className="text-sm font-medium text-blue-600 hover:underline"
          >
            View Pricing →
          </Link>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 py-12 space-y-12">
        <div className="text-center space-y-4">
          <h1 className="text-4xl font-black text-zinc-900">
            Everything You Need
          </h1>
          <p className="text-zinc-500 text-lg max-w-2xl mx-auto">
            A complete visitor management platform built for Kenyan facilities.
          </p>
        </div>

        {groups.map((group) => (
          <section key={group.title} className="space-y-6">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-indigo-100 text-indigo-700 rounded-lg">
                <group.icon className="w-6 h-6" />
              </div>
              <h2 className="text-2xl font-bold text-zinc-900">
                {group.title}
              </h2>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {group.features.map((f) => (
                <div
                  key={f.title}
                  className="bg-white rounded-xl p-5 border border-zinc-200 shadow-sm hover:shadow-md transition-shadow"
                >
                  <f.icon className="w-6 h-6 text-indigo-600 mb-3" />
                  <h3 className="font-bold text-zinc-900 mb-1">{f.title}</h3>
                  <p className="text-sm text-zinc-500">{f.desc}</p>
                </div>
              ))}
            </div>
          </section>
        ))}

        <div className="text-center py-8">
          <Link
            href="/register"
            className="inline-flex items-center gap-2 bg-zinc-900 text-white px-6 py-3 rounded-xl font-bold hover:bg-zinc-800 transition-colors"
          >
            Get Started <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </main>
    </div>
  );
}