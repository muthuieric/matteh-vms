import type { ComponentType, ReactNode } from "react";
import { AlertCircle, CheckCircle2, Info, Loader2, RefreshCw } from "lucide-react";
import { ActionButton } from "@/components/ui/action-button";
import { cn } from "@/lib/utils";

export function LoadingState({ label, className }: { label: string; className?: string }) {
  return (
    <div
      role="status"
      className={cn(
        "flex flex-col items-center justify-center gap-3 px-4 py-14 text-center text-sm font-medium text-[#4A5B70]",
        className
      )}
    >
      <Loader2 className="h-8 w-8 animate-spin text-[#0A6A90]" aria-hidden="true" />
      {label}
    </div>
  );
}

/** Grey rows in the shape of the list that is on its way. */
export function SkeletonRows({ label, rows = 4 }: { label: string; rows?: number }) {
  return (
    <div role="status" className="space-y-3 p-4 sm:p-6">
      <span className="sr-only">{label}</span>
      {Array.from({ length: rows }, (_, index) => (
        <div
          key={index}
          aria-hidden="true"
          className="flex animate-pulse items-center gap-4 rounded-lg border border-[#DCE2EA] bg-white p-4"
        >
          <div className="h-10 w-10 shrink-0 rounded-full bg-[#E8EEF4]" />
          <div className="flex-1 space-y-2">
            <div className="h-3.5 w-2/5 rounded bg-[#E8EEF4]" />
            <div className="h-3 w-3/5 rounded bg-[#EEF2F6]" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
}: {
  icon?: ComponentType<{ className?: string }>;
  title: string;
  description?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center px-4 py-12 text-center">
      {Icon && (
        <span className="mb-4 flex h-14 w-14 items-center justify-center rounded-xl border border-[#DCE2EA] bg-[#E8EEF4] text-[#0A6A90]">
          <Icon className="h-7 w-7" />
        </span>
      )}
      <p className="m-0 text-base font-bold text-[#0D2842]">{title}</p>
      {description && (
        <p className="m-0 mt-1 max-w-sm text-sm leading-relaxed text-[#4A5B70]">{description}</p>
      )}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

const NOTICE = {
  error: { icon: AlertCircle, box: "border-[#F68220]/50 bg-[#FFF4EB]", mark: "text-[#B4500A]" },
  success: { icon: CheckCircle2, box: "border-[#0A6A90]/30 bg-[#E6F4F9]", mark: "text-[#0A6A90]" },
  info: { icon: Info, box: "border-[#C3CCD8] bg-[#E8EEF4]", mark: "text-[#0A6A90]" },
} as const;

export function Notice({
  tone = "info",
  title,
  children,
  action,
  className,
}: {
  tone?: keyof typeof NOTICE;
  title?: string;
  children?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  const { icon: Icon, box, mark } = NOTICE[tone];
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={cn(
        "flex flex-col gap-3 rounded-[12px] border px-4 py-3.5 text-sm text-[#26384D] sm:flex-row sm:items-center sm:justify-between",
        box,
        className
      )}
    >
      <div className="flex min-w-0 items-start gap-3">
        <Icon className={cn("mt-0.5 h-5 w-5 shrink-0", mark)} aria-hidden="true" />
        <div className="min-w-0 leading-relaxed">
          {title && <p className="m-0 font-bold text-[#0D2842]">{title}</p>}
          {children}
        </div>
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

/** A failed load, always with a way to try again. */
export function LoadError({
  title,
  message,
  onRetry,
  retrying = false,
}: {
  title: string;
  message: string;
  onRetry: () => void;
  retrying?: boolean;
}) {
  return (
    <Notice
      tone="error"
      title={title}
      action={
        <ActionButton tone="secondary" size="sm" onClick={onRetry} busy={retrying} busyLabel="Trying...">
          <RefreshCw aria-hidden="true" /> Try again
        </ActionButton>
      }
    >
      {message}
    </Notice>
  );
}
