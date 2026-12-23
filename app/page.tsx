import Link from "next/link";
import {
  ArrowRight,
  Building2,
  KeyRound,
  BellRing,
  SlidersHorizontal,
  CheckCircle2,
  MapPin,
  PhoneCall,
  Mail,
} from "lucide-react";
import SmartChatbot from "@/components/SmartChatbot";
import { BRAND_NAME, BRAND_SUPPORT_PHONE, BRAND_SUPPORT_PHONE_LABEL } from "@/lib/brand";

export default function HomePage() {
  return (
    <div className="min-h-screen bg-[#F5F7FA] text-[#26384D] font-sans overflow-x-hidden">
      {/* Top Bar */}
      <header className="bg-[#0D2842] text-white border-b border-white/15">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 py-3 flex items-center justify-between gap-3">
          <Link
            href="/"
            className="flex min-h-11 min-w-11 items-center gap-3 no-underline"
          >
            <span className="h-9 w-9 rounded-lg bg-[#F68220] text-[#0D2842] font-black text-base flex items-center justify-center">
              M
            </span>
            <span className="text-lg font-bold tracking-tight text-white max-[430px]:sr-only">
              {BRAND_NAME}
            </span>
          </Link>

          <div className="flex items-center gap-2 sm:gap-4">
            <a
              href="#overview"
              className="hidden md:inline-flex min-h-11 items-center px-2 text-sm font-medium text-[#C9D3DF] hover:text-white transition-colors"
            >
              Overview
            </a>
            <a
              href="#deployment"
              className="hidden md:inline-flex min-h-11 items-center px-2 text-sm font-medium text-[#C9D3DF] hover:text-white transition-colors"
            >
              Deployment
            </a>
            <Link
              href="/login"
              className="inline-flex min-h-11 items-center whitespace-nowrap px-3 text-sm font-semibold text-white hover:underline underline-offset-4"
            >
              Sign in
            </Link>
            <Link
              href="/register"
              className="inline-flex items-center justify-center h-11 px-4 sm:px-5 whitespace-nowrap rounded-lg bg-[#F68220] text-[#0D2842] text-sm font-bold hover:bg-[#ff9338] transition-colors"
            >
              Create account
            </Link>
          </div>
        </div>
      </header>

      <main id="main-content">
        {/* Split Editorial Hero */}
        <section className="relative bg-[#0D2842] text-white border-b-4 border-[#F68220] overflow-hidden">
          <div
            className="pointer-events-none absolute right-0 bottom-0 w-0 h-0 border-solid border-transparent border-[#0A7BA7]/25"
            style={{ borderWidth: "0 0 240px 240px" }}
            aria-hidden="true"
          />

          <div className="mx-auto max-w-6xl px-4 sm:px-6 py-10 md:py-20 grid grid-cols-1 lg:grid-cols-12 gap-12 items-center relative z-10">
            <div className="lg:col-span-7 flex flex-col gap-5">
              <div className="flex flex-col gap-3">
                <span className="inline-flex items-center gap-2 self-start px-3 py-1 rounded-md bg-[#071A2C] border border-white/15 text-xs font-semibold tracking-[0.1em] text-[#FFB066] uppercase">
                  Cloud Access &amp; Reception Control
                </span>
                <div className="w-14 h-[3px] bg-[#F68220]" />
              </div>

              <h1 className="m-0 text-3xl sm:text-5xl font-bold tracking-[-0.02em] leading-[1.12] text-white">
                Modern front-desk management for commercial properties.
              </h1>

              <p className="m-0 text-base sm:text-lg leading-relaxed text-[#C9D3DF] max-w-xl">
                Give property managers, reception teams, and tenants one shared
                workspace to manage daily guest arrivals, tenant notifications,
                and building access logs.
              </p>

              <div className="pt-2 flex flex-wrap items-center gap-4">
                <Link
                  href="/register"
                  className="inline-flex items-center justify-center gap-2.5 h-12 px-7 rounded-lg bg-[#F68220] text-[#0D2842] text-[15px] font-bold hover:bg-[#ff9338] transition-colors"
                >
                  Register your property
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </Link>
                <Link
                  href="/login"
                  className="inline-flex items-center justify-center h-12 px-6 rounded-lg border border-white/25 bg-white/5 text-white text-[15px] font-semibold hover:bg-white/10 transition-colors"
                >
                  Staff &amp; admin login
                </Link>
              </div>
            </div>

            {/* Right Highlight Panel */}
            <div className="lg:col-span-5">
              <div className="rounded-[16px] bg-[#102A47] border border-white/15 border-t-4 border-t-[#0A7BA7] p-7 sm:p-8 flex flex-col gap-6">
                <div className="flex items-center justify-between border-b border-white/10 pb-4">
                  <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#C9D3DF]">
                    Property Onboarding
                  </span>
                  <span className="px-2.5 py-1 rounded-md bg-[#071A2C] border border-[#F68220]/40 text-[#FFB066] text-xs font-semibold">
                    30-Day Trial
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="rounded-xl bg-[#0D2842] p-4 border border-white/10">
                    <p className="m-0 text-2xl font-bold font-mono text-white">
                      &lt; 5 min
                    </p>
                    <p className="m-0 mt-1 text-xs text-[#C9D3DF]">
                      Account &amp; building setup
                    </p>
                  </div>
                  <div className="rounded-xl bg-[#0D2842] p-4 border border-white/10">
                    <p className="m-0 text-2xl font-bold font-mono text-[#F68220]">
                      0
                    </p>
                    <p className="m-0 mt-1 text-xs text-[#C9D3DF]">
                      Special hardware needed
                    </p>
                  </div>
                </div>

                <ul className="m-0 p-0 list-none flex flex-col gap-3 text-sm text-[#C9D3DF]">
                  <li className="flex items-center gap-2.5">
                    <CheckCircle2
                      className="w-4 h-4 text-[#F68220] shrink-0"
                      aria-hidden="true"
                    />
                    Dedicated tenant &amp; office directory
                  </li>
                  <li className="flex items-center gap-2.5">
                    <CheckCircle2
                      className="w-4 h-4 text-[#F68220] shrink-0"
                      aria-hidden="true"
                    />
                    Custom building branding &amp; logo
                  </li>
                  <li className="flex items-center gap-2.5">
                    <CheckCircle2
                      className="w-4 h-4 text-[#F68220] shrink-0"
                      aria-hidden="true"
                    />
                    Works on any phone, tablet, or desktop
                  </li>
                </ul>
              </div>
            </div>
          </div>
        </section>

        {/* Main Content */}
        <div className="mx-auto max-w-6xl px-4 sm:px-6 py-12 sm:py-20 flex flex-col gap-12 sm:gap-20">
          {/* Horizontal Pillar Strip */}
          <section id="overview" className="flex flex-col gap-10">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[#DCE2EA] pb-6">
              <div>
                <p className="m-0 text-[11px] font-semibold tracking-[0.14em] text-[#0A6A90] uppercase">
                  Platform Overview
                </p>
                <h2 className="m-0 mt-1.5 text-2xl sm:text-3xl font-bold tracking-tight text-[#0D2842]">
                  Built around how offices and estates operate
                </h2>
              </div>
              <p className="m-0 text-sm text-[#4A5B70] max-w-md leading-relaxed">
                Everything runs from a single cloud dashboard tailored to your
                building&apos;s floors, suites, and reception workflow.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="bg-[#FFFFFF] border border-[#DCE2EA] border-l-4 border-l-[#0D2842] rounded-[12px] p-5 sm:p-7 flex gap-4 sm:gap-5">
                <div className="w-11 h-11 rounded-lg bg-[#E8EEF4] text-[#0D2842] flex items-center justify-center shrink-0">
                  <Building2 className="w-5 h-5" aria-hidden="true" />
                </div>
                <div>
                  <h3 className="m-0 text-lg font-bold text-[#0D2842]">
                    Multi-Tenant Directory
                  </h3>
                  <p className="m-0 mt-2 text-sm leading-relaxed text-[#4A5B70]">
                    Organize companies, departments, and floor numbers so guests
                    can select their destination without reception bottlenecks.
                  </p>
                </div>
              </div>

              <div className="bg-[#FFFFFF] border border-[#DCE2EA] border-l-4 border-l-[#F68220] rounded-[12px] p-5 sm:p-7 flex gap-4 sm:gap-5">
                <div className="w-11 h-11 rounded-lg bg-[#FFF4EB] text-[#B4500A] flex items-center justify-center shrink-0">
                  <BellRing className="w-5 h-5" aria-hidden="true" />
                </div>
                <div>
                  <h3 className="m-0 text-lg font-bold text-[#0D2842]">
                    Automated Arrival Dispatch
                  </h3>
                  <p className="m-0 mt-2 text-sm leading-relaxed text-[#4A5B70]">
                    Eliminate front-desk phone calls by alerting staff members
                    the moment their scheduled or walk-in guest checks in.
                  </p>
                </div>
              </div>

              <div className="bg-[#FFFFFF] border border-[#DCE2EA] border-l-4 border-l-[#0A6A90] rounded-[12px] p-5 sm:p-7 flex gap-4 sm:gap-5">
                <div className="w-11 h-11 rounded-lg bg-[#E6F4F9] text-[#0A6A90] flex items-center justify-center shrink-0">
                  <KeyRound className="w-5 h-5" aria-hidden="true" />
                </div>
                <div>
                  <h3 className="m-0 text-lg font-bold text-[#0D2842]">
                    Controlled Staff Permissions
                  </h3>
                  <p className="m-0 mt-2 text-sm leading-relaxed text-[#4A5B70]">
                    Assign clear roles across property managers, receptionists,
                    and gate personnel so each team only sees what it needs.
                  </p>
                </div>
              </div>

              <div className="bg-[#FFFFFF] border border-[#DCE2EA] border-l-4 border-l-[#0D2842] rounded-[12px] p-5 sm:p-7 flex gap-4 sm:gap-5">
                <div className="w-11 h-11 rounded-lg bg-[#E8EEF4] text-[#0D2842] flex items-center justify-center shrink-0">
                  <SlidersHorizontal className="w-5 h-5" aria-hidden="true" />
                </div>
                <div>
                  <h3 className="m-0 text-lg font-bold text-[#0D2842]">
                    Configurable Entry Rules
                  </h3>
                  <p className="m-0 mt-2 text-sm leading-relaxed text-[#4A5B70]">
                    Adapt required visitor fields, pass validity windows, and
                    sign-out policies to match your property&apos;s security
                    standards.
                  </p>
                </div>
              </div>
            </div>
          </section>

          {/* Bottom Call-to-Action Banner */}
          <section
            id="deployment"
            className="rounded-[16px] bg-[#FFFFFF] border border-[#DCE2EA] border-t-4 border-t-[#0A6A90] p-8 sm:p-12 flex flex-col lg:flex-row lg:items-center justify-between gap-8"
          >
            <div className="max-w-xl flex flex-col gap-2.5">
              <p className="m-0 text-[11px] font-semibold tracking-[0.14em] text-[#0A6A90] uppercase">
                Get Started
              </p>
              <h2 className="m-0 text-2xl sm:text-3xl font-bold tracking-tight text-[#0D2842]">
                Ready to modernize your reception desk?
              </h2>
              <p className="m-0 text-sm sm:text-base text-[#4A5B70] leading-relaxed">
                Register your building online and test the full platform free
                for 30 days with direct engineering support.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row gap-3 shrink-0">
              <Link
                href="/register"
                className="inline-flex items-center justify-center gap-2.5 h-12 px-7 rounded-lg bg-[#0D2842] text-white text-sm font-semibold border-0 border-b-4 border-b-[#F68220] hover:bg-[#0A7BA7] transition-colors"
              >
                Start free trial
                <ArrowRight
                  className="w-4 h-4 stroke-[#F68220]"
                  aria-hidden="true"
                />
              </Link>
              <Link
                href="/login"
                className="inline-flex items-center justify-center h-12 px-6 rounded-lg border border-[#C3CCD8] bg-[#F8FAFC] text-[#0D2842] text-sm font-semibold hover:bg-[#E8EEF4] transition-colors"
              >
                Sign in
              </Link>
            </div>
          </section>
        </div>
      </main>

      {/* Clean Minimal Footer */}
      <footer className="bg-[#0D2842] text-[#C9D3DF] border-t-4 border-[#F68220] py-12">
        <div className="mx-auto max-w-6xl px-6 flex flex-col md:flex-row justify-between gap-8">
          <div className="flex flex-col gap-2">
            <span className="text-base font-bold text-white">{BRAND_NAME}</span>
            <p className="m-0 text-sm text-[#C9D3DF] flex items-center gap-1.5">
              <MapPin
                className="w-3.5 h-3.5 text-[#F68220]"
                aria-hidden="true"
              />
              Corner House, 13th Floor, Kimathi Street, Nairobi, Kenya
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-x-6 gap-y-1 pb-16 text-sm sm:pb-0">
            <a
              href={`tel:${BRAND_SUPPORT_PHONE}`}
              className="inline-flex min-h-11 items-center gap-1.5 text-[#C9D3DF] hover:text-white transition-colors"
            >
              <PhoneCall
                className="w-3.5 h-3.5 text-[#F68220]"
                aria-hidden="true"
              />
              {BRAND_SUPPORT_PHONE_LABEL}
            </a>
            <a
              href="mailto:mattehltd@gmail.com"
              className="inline-flex min-h-11 items-center gap-1.5 text-[#C9D3DF] hover:text-white transition-colors"
            >
              <Mail className="w-3.5 h-3.5 text-[#F68220]" aria-hidden="true" />
              mattehltd@gmail.com
            </a>
            <Link
              href="/privacy"
              className="inline-flex min-h-11 items-center text-[#C9D3DF] hover:text-white underline underline-offset-2 transition-colors"
            >
              Privacy Policy
            </Link>
            <Link
              href="/terms"
              className="inline-flex min-h-11 items-center text-[#C9D3DF] hover:text-white underline underline-offset-2 transition-colors"
            >
              Terms of Use
            </Link>
          </div>
        </div>
      </footer>

      <SmartChatbot />
    </div>
  );
}
