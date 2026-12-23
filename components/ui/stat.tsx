import type { ComponentType, ReactNode } from "react";
import { cn } from "@/lib/utils";

/** One figure with its name. A value of null means it is not known (yet). */
export function Stat({
  label,
  value,
  note,
  icon: Icon,
  alert = false,
}: {
  label: string;
  value: ReactNode;
  note?: ReactNode;
  icon?: ComponentType<{ className?: string }>;
  /** Amber, for figures that ask for action. */
  alert?: boolean;
}) {
  return (
    <div className="flex min-w-0 items-center justify-between gap-3 rounded-[12px] border border-[#DCE2EA] bg-white p-3 sm:p-5">
      <div className="min-w-0">
        <p
          className={cn(
            "m-0 text-xs font-semibold leading-tight sm:text-sm",
            alert ? "text-[#B4500A]" : "text-[#0A6A90]"
          )}
        >
          {label}
        </p>
        <p className="m-0 mt-1 break-words text-xl font-bold tabular-nums text-[#0D2842] sm:text-2xl">
          {value ?? (
            <>
              <span aria-hidden="true">—</span>
              <span className="sr-only">Not loaded</span>
            </>
          )}
        </p>
        {note && <p className="m-0 mt-1 text-xs text-[#4A5B70]">{note}</p>}
      </div>
      {Icon && (
        <span
          aria-hidden="true"
          className={cn(
            "hidden shrink-0 rounded-lg border p-2.5 sm:inline-flex",
            alert
              ? "border-[#F68220]/30 bg-[#FFF4EB] text-[#B4500A]"
              : "border-[#DCE2EA] bg-[#E8EEF4] text-[#0A6A90]"
          )}
        >
          <Icon className="h-5 w-5" />
        </span>
      )}
    </div>
  );
}
