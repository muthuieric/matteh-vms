import Link from "next/link";
import { ShieldAlert, ArrowLeft } from "lucide-react";
import { PublicHeader } from "@/components/PublicHeader";
import { BRAND_NAME } from "@/lib/brand";

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col bg-[#F5F7FA] text-[#26384D]">
      <PublicHeader />
      <main className="flex flex-1 items-center justify-center px-4 py-12">
        <div className="w-full max-w-md rounded-[12px] border border-[#DCE2EA] border-t-4 border-t-[#0A6A90] bg-[#FFFFFF] p-8 text-center">
          <div className="mx-auto mb-5 flex h-12 w-12 items-center justify-center rounded-xl border border-[#F68220]/35 bg-[#FFF4EB] text-[#B4500A]">
            <ShieldAlert className="h-6 w-6 text-[#F68220]" />
          </div>
          <p className="m-0 font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[#0A6A90]">
            Error 404
          </p>
          <h1 className="m-0 mt-1.5 text-2xl font-bold tracking-tight text-[#0D2842]">
            Page not found
          </h1>
          <p className="m-0 mt-2 text-sm leading-relaxed text-[#4A5B70]">
            The page you requested has moved, does not exist, or you do not have clearance to view it.
          </p>
          <Link
            href="/"
            className="mt-6 inline-flex h-[46px] w-full items-center justify-center gap-2 rounded-lg bg-[#0D2842] hover:bg-[#0A7BA7] px-5 text-sm font-semibold text-white border-b-4 border-b-[#F68220] transition-colors"
          >
            <ArrowLeft className="h-4 w-4 text-[#F68220]" /> Return to {BRAND_NAME}
          </Link>
        </div>
      </main>
    </div>
  );
}