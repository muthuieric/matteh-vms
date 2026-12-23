"use client";

import { useState } from "react";
import Image from "next/image";
import { cn } from "@/lib/utils";

const LEGACY_BUCKET = "https://pub-cdeae69d6505439abecf6e0edbd7cf72.r2.dev/";

/**
 * A company's logo, or its initials when there is none or it does not load. Links saved by older
 * releases have expired, so only addresses that still work are shown.
 */
export function CompanyLogo({
  src,
  name,
  size,
  className = "",
}: {
  src: string | null | undefined;
  name: string;
  size: number;
  className?: string;
}) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const usable = src?.startsWith("/api/logos/") || src?.startsWith(LEGACY_BUCKET);

  if (src && usable && src !== failedSrc) {
    return (
      <Image
        src={src}
        alt={`${name} logo`}
        width={size}
        height={size}
        style={{ width: size, height: size }}
        onError={() => setFailedSrc(src)}
        className={cn(
          "shrink-0 rounded-lg border border-[#DCE2EA] bg-white object-cover",
          className
        )}
      />
    );
  }
  return (
    <div
      aria-hidden="true"
      style={{ width: size, height: size }}
      className={cn(
        "flex shrink-0 items-center justify-center rounded-lg bg-[#0D2842] text-xs font-bold text-[#F68220]",
        className
      )}
    >
      {initials(name) || "M"}
    </div>
  );
}

/** The first letters of the first two words. */
function initials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => Array.from(word)[0] ?? "")
    .join("")
    .toUpperCase();
}
