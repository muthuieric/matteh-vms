import Image from "next/image";

const LEGACY_BUCKET = "https://pub-cdeae69d6505439abecf6e0edbd7cf72.r2.dev/";

/**
 * A company's logo, or its initial when there is none. Links saved by older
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
  if (src?.startsWith("/api/logos/") || src?.startsWith(LEGACY_BUCKET)) {
    return (
      <Image
        src={src}
        alt={`${name} logo`}
        width={size}
        height={size}
        style={{ width: size, height: size }}
        className={`rounded-lg object-cover border border-[#DCE2EA] bg-white shrink-0 ${className}`}
      />
    );
  }
  return (
    <div
      aria-hidden="true"
      style={{ width: size, height: size }}
      className={`bg-[#0D2842] rounded-lg flex items-center justify-center text-[#F68220] font-bold text-xs shrink-0 ${className}`}
    >
      {name.trim()[0]?.toUpperCase() || "M"}
    </div>
  );
}
