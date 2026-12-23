"use client";

import { useId, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { useDialogFocus } from "@/hooks/useDialogFocus";
import { cn } from "@/lib/utils";

const WIDTHS = { sm: "max-w-sm", md: "max-w-md", lg: "max-w-2xl" } as const;

interface ModalProps {
  title: ReactNode;
  eyebrow?: string;
  description?: ReactNode;
  onClose: () => void;
  children?: ReactNode;
  /** Stays visible under a scrolling body. */
  footer?: ReactNode;
  size?: keyof typeof WIDTHS;
  /** While a request runs the dialog cannot be dismissed. */
  busy?: boolean;
  /** Off for forms, so that a stray tap does not lose what was typed. */
  closeOnBackdrop?: boolean;
  role?: "dialog" | "alertdialog";
  bodyClassName?: string;
}

/** The one dialog frame of the app. Render it only while it is open. */
export function Modal({
  title,
  eyebrow,
  description,
  onClose,
  children,
  footer,
  size = "md",
  busy = false,
  closeOnBackdrop = true,
  role = "dialog",
  bodyClassName,
}: ModalProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const descriptionId = useId();
  const close = () => {
    if (!busy) onClose();
  };
  useDialogFocus(panelRef, { active: true, onClose: close });

  return createPortal(
    <div
      className="fixed inset-0 z-[80] flex items-end justify-center bg-[#0D2842]/75 sm:items-center sm:p-4"
      onMouseDown={(event) => {
        if (closeOnBackdrop && event.target === event.currentTarget) close();
      }}
    >
      <div
        ref={panelRef}
        role={role}
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descriptionId : undefined}
        aria-busy={busy || undefined}
        tabIndex={-1}
        className={cn(
          "flex max-h-[94dvh] w-full flex-col overflow-hidden rounded-t-[16px] border border-[#DCE2EA] bg-white text-[#26384D] shadow-2xl outline-none sm:max-h-[90dvh] sm:rounded-[12px]",
          WIDTHS[size]
        )}
      >
        <div
          data-surface="dark"
          className="flex shrink-0 items-start justify-between gap-3 border-b-4 border-b-[#F68220] bg-[#0D2842] py-3 pl-5 pr-3 text-white sm:pl-6"
        >
          <div className="min-w-0 py-1">
            {eyebrow && (
              <p className="m-0 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#F68220]">
                {eyebrow}
              </p>
            )}
            <h2 id={titleId} className="m-0 break-words text-lg font-bold text-white sm:text-xl">
              {title}
            </h2>
            {description && (
              <p id={descriptionId} className="m-0 mt-1 text-sm text-[#C9D3DF]">
                {description}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={close}
            disabled={busy}
            aria-label="Close"
            className="inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-lg bg-white/10 text-white hover:bg-white/20 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
        {children && (
          <div className={cn("min-h-0 flex-1 overflow-y-auto overscroll-contain p-5 sm:p-6", bodyClassName)}>
            {children}
          </div>
        )}
        {footer && (
          <div className="flex shrink-0 flex-col-reverse gap-3 border-t border-[#DCE2EA] bg-white px-5 py-4 sm:flex-row sm:justify-end sm:px-6">
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}
