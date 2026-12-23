"use client";

import { QrImage } from "@/components/QrImage";
import { passPath } from "@/lib/visitors/pass-link";

/** The QR code a guard scans to let the pass holder in. */
export function PassQr({ token }: { token: string }) {
  const origin = typeof window === "undefined" ? "" : window.location.origin;
  return (
    <div className="mx-auto w-fit rounded-xl border border-[#DCE2EA] bg-[#FFFFFF] p-3">
      <QrImage
        value={`${origin}${passPath(token)}`}
        alt="Visitor pass QR code"
        size={220}
        className="h-[220px] w-[220px]"
      />
    </div>
  );
}
