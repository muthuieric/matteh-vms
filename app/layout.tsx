import type { Metadata } from "next";
import "./globals.css";
import { Providers } from "@/components/Providers";
import { SupabaseLockErrorBoundary } from "@/components/SupabaseLockErrorBoundary";
import { LockBrokenRejectionSuppressor } from "@/components/LockBrokenRejectionSuppressor";
import { validateServerEnv } from "@/lib/env";
import { SWRegister } from "@/components/SWRegister";

validateServerEnv();

// System font stack (self-hosted, no external Google Fonts calls).
// Font CSS variables are defined in app/globals.css.
export const metadata: Metadata = {
  title: "Matteh VMS | Modern Security & Visitor Management",
  description:
    "Visitor management system designed for automated gates, secure workspaces, and high-traffic facilities.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="font-sans scroll-smooth">
      <head>
        <link rel="manifest" href="/manifest.json" />
        <meta name="theme-color" content="#0A7BA7" />
        <meta name="mobile-web-app-capable" content="yes" />
      </head>
      <body className="antialiased bg-[#F5F7FA] text-[#26384D] selection:bg-[#0A7BA7]/20 selection:text-[#0D2842]">
        <LockBrokenRejectionSuppressor />
        <SWRegister />
        <SupabaseLockErrorBoundary fallback={null}>
          <Providers>{children}</Providers>
        </SupabaseLockErrorBoundary>
      </body>
    </html>
  );
}
