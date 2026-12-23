import type { ReactNode } from "react";
import { BRAND_NAME } from "@/lib/brand";

export interface PageHeaderProps {
  eyebrow?: string;
  sectionLabel?: string;
  title: string;
  description?: string;
  actions?: ReactNode;
}

export function PageHeader({
  eyebrow = BRAND_NAME,
  sectionLabel,
  title,
  description,
  actions,
}: PageHeaderProps) {
  return (
    <div
      data-surface="dark"
      className="relative overflow-hidden rounded-[16px] bg-[#0D2842] text-white border border-white/15 border-b-4 border-b-[#F68220] p-5 sm:p-7"
    >
      <div
        className="pointer-events-none absolute right-0 bottom-0 w-0 h-0 border-solid border-transparent border-[#0A7BA7]/40"
        style={{ borderWidth: "0 0 180px 180px" }}
        aria-hidden="true"
      />

      <div className="relative z-10 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
        <div className="min-w-0 flex flex-col gap-1.5 max-w-2xl">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#C9D3DF]">
              {eyebrow}
            </span>
            {sectionLabel && (
              <>
                <span className="text-white/40" aria-hidden="true">
                  /
                </span>
                <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#F68220]">
                  {sectionLabel}
                </span>
              </>
            )}
          </div>

          <h1 className="m-0 break-words text-2xl sm:text-3xl font-bold tracking-[-0.02em] text-white leading-tight">
            {title}
          </h1>

          {description && (
            <p className="m-0 text-sm text-[#C9D3DF] leading-relaxed">
              {description}
            </p>
          )}
        </div>

        {actions && (
          <div className="flex flex-wrap items-center gap-3 lg:shrink-0 lg:justify-end">
            {actions}
          </div>
        )}
      </div>
    </div>
  );
}
