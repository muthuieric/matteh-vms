import Link from "next/link";
import { ShieldCheck } from "lucide-react";
import { BRAND_NAME } from "@/lib/brand";

export function PublicFooter() {
  return (
    <footer className="border-t border-white/10 bg-[#0D2842] text-white">
      <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-6 px-4 py-10 sm:flex-row sm:items-center sm:px-6">
        <div className="flex items-center gap-3">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#102A47] border border-[#0A7BA7]/40 text-[#F68220]">
            <ShieldCheck className="h-4 w-4" />
          </span>
          <div>
            <span className="text-sm font-bold tracking-tight text-white">
              {BRAND_NAME}
            </span>
            <p className="m-0 text-xs text-[#C9D3DF]">
              Built for modern Kenyan commercial buildings, estates, and institutions.
            </p>
          </div>
        </div>

        <nav aria-label="Footer" className="flex flex-wrap items-center gap-5 text-sm text-[#C9D3DF]">
          <Link href="/login" className="hover:text-[#F68220] transition-colors">
            Sign In
          </Link>
          <Link href="/register" className="hover:text-[#F68220] transition-colors">
            Register
          </Link>
        </nav>
      </div>
      <div className="border-t border-white/10 bg-[#102A47] py-4 text-center text-xs text-[#B8C4D2]">
        &copy; {new Date().getFullYear()} {BRAND_NAME}. All rights reserved.
      </div>
    </footer>
  );
}