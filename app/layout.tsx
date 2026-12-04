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
  title: "matteh-vms | Modern Security & Visitor Management",
  description: "The ultra-modern visitor management system designed for automated gates, secure workspaces, and high-traffic facilities.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="scroll-smooth">
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased bg-zinc-50 text-zinc-900`}
      >
        <LockBrokenRejectionSuppressor />
        <SupabaseLockErrorBoundary fallback={null}>
          <Providers>{children}</Providers>
        </SupabaseLockErrorBoundary>
      </body>
    </html>
  );
}