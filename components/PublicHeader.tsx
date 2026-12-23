"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, ShieldCheck, X } from "lucide-react";
import { BRAND_NAME } from "@/lib/brand";

const NAV_LINKS = [
  { href: "/#overview", label: "Overview" },
  { href: "/#deployment", label: "Deployment" },
  { href: "/login", label: "Sign in" },
];

export function PublicHeader() {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <header data-surface="dark" className="sticky top-0 z-40 border-b border-white/10 bg-[#0D2842] text-white">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
        <Link
          href="/"
          className="flex min-h-11 items-center gap-2.5 text-white"
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#102A47] border border-[#0A7BA7]/40 text-[#F68220]">
            <ShieldCheck className="h-4 w-4" />
          </span>
          <span className="text-lg font-bold tracking-tight">{BRAND_NAME}</span>
        </Link>

        <nav aria-label="Primary" className="hidden items-center gap-6 sm:flex">
          {NAV_LINKS.map((link) => {
            const active = pathname === link.href;
            return (
              <Link
                key={link.href}
                href={link.href}
                aria-current={active ? "page" : undefined}
                className={`inline-flex min-h-11 items-center text-sm transition-colors ${
                  active
                    ? "text-[#F68220] font-semibold"
                    : "text-[#C9D3DF] hover:text-white font-medium"
                }`}
              >
                {link.label}
              </Link>
            );
          })}
          <Link
            href="/register"
            className="inline-flex h-11 items-center justify-center rounded-lg bg-[#102A47] hover:bg-[#0A7BA7] px-4 text-sm font-semibold text-white border border-white/20 border-b-2 border-b-[#F68220] transition-colors"
          >
            Create account
          </Link>
        </nav>

        <button
          type="button"
          onClick={() => setMobileOpen(!mobileOpen)}
          aria-expanded={mobileOpen}
          aria-controls="public-mobile-nav"
          aria-label={mobileOpen ? "Close navigation menu" : "Open navigation menu"}
          className="inline-flex h-11 w-11 items-center justify-center rounded-lg border border-white/15 text-[#C9D3DF] hover:bg-white/10 hover:text-white sm:hidden cursor-pointer"
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {mobileOpen && (
        <nav
          id="public-mobile-nav"
          aria-label="Mobile"
          className="border-t border-white/10 bg-[#102A47] px-4 py-3 sm:hidden"
        >
          <div className="flex flex-col gap-1">
            {NAV_LINKS.map((link) => {
              const active = pathname === link.href;
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  onClick={() => setMobileOpen(false)}
                  aria-current={active ? "page" : undefined}
                  className={`flex min-h-11 items-center rounded-lg px-3 text-sm ${
                    active
                      ? "bg-[#0D2842] text-[#F68220] font-semibold"
                      : "text-[#C9D3DF] hover:bg-[#0D2842]/60 hover:text-white font-medium"
                  }`}
                >
                  {link.label}
                </Link>
              );
            })}
            <Link
              href="/register"
              onClick={() => setMobileOpen(false)}
              className="mt-2 inline-flex h-11 items-center justify-center rounded-lg bg-[#0D2842] hover:bg-[#0A7BA7] px-4 text-sm font-semibold text-white border border-white/20 border-b-4 border-b-[#F68220]"
            >
              Create account
            </Link>
          </div>
        </nav>
      )}
    </header>
  );
}
