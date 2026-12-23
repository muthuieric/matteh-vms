import type { ComponentProps } from "react";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

const TONES = {
  primary:
    "border-0 border-b-4 border-b-[#F68220] bg-[#0D2842] text-white hover:bg-[#0A6A90] disabled:border disabled:border-[#DCE2EA] disabled:bg-[#E8EEF4] disabled:text-[#4A5B70]",
  secondary:
    "border border-[#C3CCD8] bg-white text-[#0D2842] hover:bg-[#E8EEF4] disabled:bg-[#F5F7FA] disabled:text-[#4A5B70]",
  danger:
    "border border-[#B4500A] bg-[#B4500A] text-white hover:bg-[#963F05] disabled:border-[#DCE2EA] disabled:bg-[#E8EEF4] disabled:text-[#4A5B70]",
  dangerOutline:
    "border border-[#B4500A]/40 bg-white text-[#B4500A] hover:bg-[#FFF4EB] disabled:text-[#4A5B70]",
  /** For navy surfaces. */
  onDark: "border border-white/30 bg-white/10 text-white hover:bg-white/20 disabled:opacity-60",
  accent: "border-0 bg-[#F68220] text-[#0D2842] font-bold hover:bg-[#ff9338] disabled:opacity-60",
} as const;

const SIZES = {
  /** 40px: rows and toolbars. */
  sm: "min-h-10 px-3.5 text-sm",
  md: "min-h-11 px-5 text-sm",
  lg: "min-h-12 px-6 text-[15px]",
} as const;

export function actionButtonClass(
  tone: keyof typeof TONES = "primary",
  size: keyof typeof SIZES = "md",
  className?: string
): string {
  return cn(
    "inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg py-1.5 text-center font-semibold no-underline transition-colors disabled:cursor-not-allowed [&_svg]:h-4 [&_svg]:w-4 [&_svg]:shrink-0",
    TONES[tone],
    SIZES[size],
    className
  );
}

type ActionButtonProps = ComponentProps<"button"> & {
  tone?: keyof typeof TONES;
  size?: keyof typeof SIZES;
  /** Shows a spinner and blocks further clicks until the request ends. */
  busy?: boolean;
  busyLabel?: string;
};

export function ActionButton({
  tone,
  size,
  busy = false,
  busyLabel,
  type = "button",
  disabled,
  className,
  children,
  ...props
}: ActionButtonProps) {
  return (
    <button
      {...props}
      type={type}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
      className={actionButtonClass(tone, size, className)}
    >
      {busy ? (
        <>
          <Loader2 className="animate-spin" aria-hidden="true" />
          {busyLabel ?? children}
        </>
      ) : (
        children
      )}
    </button>
  );
}
