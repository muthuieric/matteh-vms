import { Grid3X3, LayoutGrid, Clock, Target } from "lucide-react";
import { BRAND_NAME } from "@/lib/brand";

interface AuthBrandAsideProps {
  compact?: boolean;
  showEngineeringFooter?: boolean;
}

const FEATURES = [
  {
    icon: Grid3X3,
    title: "QR self-registration",
    desc: "Visitors sign in on their own phone before reaching the desk.",
  },
  {
    icon: LayoutGrid,
    title: "Guard verification against ID",
    desc: "Guards confirm each entry against the visitor's national ID or passport.",
  },
  {
    icon: Clock,
    title: "Instant host SMS",
    desc: "Hosts are notified the moment their guest arrives, from sender ID MATTEHLTD.",
  },
  {
    icon: Target,
    title: "Complete digital audit trail",
    desc: "Every check-in and check-out time-stamped, searchable and exportable.",
  },
];

export function AuthBrandAside({
  compact = false,
  showEngineeringFooter = false,
}: AuthBrandAsideProps) {
  return (
    <>
      <div className={compact ? "flex flex-col gap-3" : "flex flex-col gap-5"}>
        <div
          className={`${
            compact ? "w-44 h-11 px-3.5 text-xs" : "w-48 h-14 px-4 text-sm"
          } rounded-lg border border-white/25 bg-white/10 flex items-center justify-center font-semibold tracking-wider text-white uppercase`}
        >
          {BRAND_NAME}
        </div>
        <div className={compact ? "w-12 h-[3px] bg-[#F68220]" : "w-16 h-[4px] bg-[#F68220]"} />
        <p
          className={`m-0 ${
            compact ? "text-[10px] tracking-[0.16em]" : "text-[11px] tracking-[0.18em]"
          } leading-relaxed font-medium text-[#C9D3DF] uppercase`}
        >
          INTELLIGENT INFRASTRUCTURE, EXPERTLY ENGINEERED.
        </p>
      </div>

      <div className={compact ? "flex flex-col gap-2.5 max-w-[420px]" : "flex flex-col gap-4 max-w-[440px]"}>
        <p
          className={`m-0 ${
            compact ? "text-[11px]" : "text-[12px]"
          } font-semibold tracking-[0.14em] text-[#F68220] uppercase`}
        >
          {BRAND_NAME}
        </p>
        <h1
          className={`m-0 ${
            compact
              ? "text-[28px] xl:text-[34px]"
              : "text-[32px] sm:text-[36px] lg:text-[42px]"
          } leading-[1.15] font-bold tracking-[-0.02em] text-white`}
        >
          Every visitor, verified at the gate.
        </h1>
        <p
          className={`m-0 ${
            compact ? "text-[13px]" : "text-[14px] sm:text-[15px]"
          } leading-relaxed text-[#C9D3DF]`}
        >
          Replace the paper visitors&apos; book with QR self-registration, guard verification
          against ID, and instant SMS alerts to hosts.
        </p>
      </div>

      <ul
        className={`list-none m-0 p-0 flex flex-col ${
          compact ? "gap-3.5 max-w-[420px]" : "gap-5 max-w-[440px]"
        }`}
      >
        {FEATURES.map(({ icon: Icon, title, desc }) => (
          <li
            key={title}
            className={`flex ${compact ? "gap-3" : "gap-3.5"} items-start`}
          >
            <span
              className={`shrink-0 ${
                compact ? "w-8 h-8 mt-0.5" : "w-10 h-10"
              } rounded-lg bg-[#0A6A90]/25 flex items-center justify-center border border-white/15`}
            >
              <Icon
                className={compact ? "w-4 h-4 text-[#F68220]" : "w-5 h-5 text-[#F68220]"}
                strokeWidth={2}
              />
            </span>
            <div className="min-w-0">
              <p
                className={`m-0 ${
                  compact ? "text-[13px] leading-snug" : "mb-1 text-[14px]"
                } font-semibold text-white`}
              >
                {title}
              </p>
              <p
                className={`m-0 ${
                  compact ? "text-[12px] leading-snug mt-0.5" : "text-[13px] leading-relaxed"
                } text-[#C9D3DF]`}
              >
                {desc}
              </p>
            </div>
          </li>
        ))}
      </ul>

      {showEngineeringFooter && (
        <div className="pt-6 border-t border-white/10 max-w-[440px]">
          <p className="m-0 text-[11px] font-semibold tracking-[0.14em] text-[#F68220] mb-2 uppercase">
            PEOPLE &rarr; PLAN &rarr; ENGINEER &rarr; DELIVER &rarr; SUPPORT
          </p>
          <p className="m-0 text-[12px] leading-relaxed text-[#C9D3DF]">
            Engineered and supported in Nairobi by Matteh Limited &mdash; Hikvision Elite
            Installer.
          </p>
        </div>
      )}
    </>
  );
}