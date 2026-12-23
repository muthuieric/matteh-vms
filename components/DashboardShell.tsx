"use client";

import { useEffect, useRef, useState, type ComponentType, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, X, LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useDialogFocus } from "@/hooks/useDialogFocus";
import { CompanyLogo } from "@/components/CompanyLogo";
import { BRAND_NAME } from "@/lib/brand";

export interface DashboardNavItem {
  label: string;
  href: string;
  icon: ComponentType<{ className?: string }>;
  badge?: string | number;
}

export interface DashboardShellProps {
  title?: string;
  subtitle?: string;
  /** Shows this company's logo in place of the platform's. */
  company?: { name: string; logo_url?: string | null } | null;
  navItems: DashboardNavItem[];
  banner?: ReactNode;
  sidebarFooter?: ReactNode;
  onSignOut?: () => void | Promise<void>;
  children: ReactNode;
}

function ShellLogo({ company, size }: { company: DashboardShellProps["company"]; size: number }) {
  return (
    <CompanyLogo
      src={company?.logo_url}
      name={company?.name ?? BRAND_NAME[0]}
      size={size}
      // A wide logo is shown whole. The colours are for the initials on the navy sidebar.
      className={
        company?.logo_url
          ? "bg-white object-contain text-[#0D2842]"
          : "bg-[#F68220] text-sm font-black text-[#0D2842]"
      }
    />
  );
}

export function DashboardShell({
  title = BRAND_NAME,
  subtitle = "Facility Operations",
  company,
  navItems,
  banner,
  sidebarFooter,
  onSignOut,
  children,
}: DashboardShellProps) {
  const pathname = usePathname();
  // The most specific match: /dashboard/x/billing also starts with /dashboard/x.
  const activeHref = navItems
    .map((item) => item.href)
    .filter((href) => pathname === href || pathname?.startsWith(`${href}/`))
    .sort((a, b) => b.length - a.length)[0];
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setMobileOpen(false), 0);
    return () => clearTimeout(timer);
  }, [pathname]);

  const drawerRef = useRef<HTMLElement>(null);
  useDialogFocus(drawerRef, { active: mobileOpen, onClose: () => setMobileOpen(false) });

  const renderNavContent = () => (
    <div className="flex h-full flex-col justify-between p-5">
      <div className="flex flex-col gap-6">
        <div className="flex flex-col gap-2 border-b border-white/15 pb-5">
          <div className="flex items-center gap-2.5">
            <ShellLogo company={company} size={40} />
            <div className="min-w-0">
              <p className="m-0 text-sm font-bold text-white truncate">{title}</p>
              <p className="m-0 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#C9D3DF] truncate">
                {subtitle}
              </p>
            </div>
          </div>
        </div>

        <nav aria-label="Primary navigation" className="flex flex-col gap-1.5">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = item.href === activeHref;

            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={isActive ? "page" : undefined}
                onClick={() => setMobileOpen(false)}
                className={`flex min-h-11 items-center justify-between gap-3 rounded-lg px-3.5 py-2 text-sm font-medium transition-colors no-underline ${
                  isActive
                    ? "bg-[#0A6A90] text-white border-l-4 border-l-[#F68220] font-semibold"
                    : "text-[#C9D3DF] hover:bg-white/10 hover:text-white"
                }`}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <Icon
                    className={`w-4 h-4 shrink-0 ${
                      isActive ? "text-[#F68220]" : "text-[#C9D3DF]"
                    }`}
                  />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.badge !== undefined && (
                  <span className="rounded-md bg-white/15 px-2 py-0.5 text-[11px] font-mono font-semibold text-white">
                    {item.badge}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>
      </div>

      <div className="flex flex-col gap-4 pt-5 border-t border-white/15">
        {sidebarFooter}
        {onSignOut && (
          <Button
            type="button"
            variant="ghost"
            onClick={() => void onSignOut()}
            className="w-full justify-start gap-2.5 h-11 px-3.5 text-sm font-medium text-[#C9D3DF] hover:bg-white/10 hover:text-white cursor-pointer"
          >
            <LogOut className="w-4 h-4 text-[#F68220]" />
            Sign out
          </Button>
        )}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F5F7FA] text-[#26384D] flex flex-col lg:flex-row">
      <a
        href="#main-content"
        className="visually-hidden fixed left-3 top-3 z-[100] rounded-lg bg-white px-4 py-3 text-sm font-semibold text-[#0D2842] shadow-lg"
      >
        Skip to main content
      </a>

      {/* Desktop Sidebar */}
      <aside data-surface="dark" className="hidden lg:block print:!hidden lg:w-64 shrink-0 bg-[#0D2842] text-white border-r-4 border-r-[#F68220]">
        <div className="sticky top-0 h-screen overflow-y-auto">
          {renderNavContent()}
        </div>
      </aside>

      {/* Mobile Top Bar */}
      <header
        data-surface="dark"
        className="lg:hidden print:hidden sticky top-0 z-30 flex items-center justify-between gap-3 bg-[#0D2842] text-white px-4 py-2 border-b-4 border-b-[#F68220]"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <ShellLogo company={company} size={32} />
          <span className="text-sm font-bold text-white truncate">{title}</span>
        </div>

        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          aria-expanded={mobileOpen}
          aria-label={mobileOpen ? "Close navigation menu" : "Open navigation menu"}
          className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-white/20 bg-white/10 text-white hover:bg-white/15 cursor-pointer"
        >
          {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </header>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="lg:hidden fixed inset-0 z-40 flex">
          <div
            className="fixed inset-0 bg-[#0D2842]/70"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <aside
            ref={drawerRef}
            role="dialog"
            aria-modal="true"
            aria-label="Navigation menu"
            tabIndex={-1}
            data-surface="dark"
            className="relative z-10 w-72 max-w-[85vw] bg-[#0D2842] text-white border-r-4 border-r-[#F68220] overflow-y-auto outline-none"
          >
            {renderNavContent()}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {banner && (
          <div className="px-4 sm:px-6 lg:px-8 pt-4 print:hidden">
            <div className="mx-auto max-w-7xl">{banner}</div>
          </div>
        )}

        <main
          id="main-content"
          tabIndex={-1}
          className="flex-1 min-w-0 px-4 sm:px-6 lg:px-8 py-4 sm:py-6 outline-none"
        >
          <div className="mx-auto max-w-7xl flex flex-col gap-4 sm:gap-6">{children}</div>
        </main>
      </div>
    </div>
  );
}