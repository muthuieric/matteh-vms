import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { Providers } from "@/components/Providers";
import { SupabaseLockErrorBoundary } from "@/components/SupabaseLockErrorBoundary";
import { LockBrokenRejectionSuppressor } from "@/components/LockBrokenRejectionSuppressor";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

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
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} font-sans scroll-smooth`}>
      <body className="antialiased bg-[#F5F7FA] text-[#26384D] selection:bg-[#0A7BA7]/20 selection:text-[#0D2842]">
        <LockBrokenRejectionSuppressor />
        <SupabaseLockErrorBoundary fallback={null}>
          <Providers>{children}</Providers>
        </SupabaseLockErrorBoundary>
      </body>
    </html>
  );
}