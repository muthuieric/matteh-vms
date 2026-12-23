import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Shared look of text inputs and selects. */
export const controlClass =
  "h-12 w-full rounded-lg border border-[#C3CCD8] bg-[#F8FAFC] px-3.5 text-[#0D2842] placeholder:text-[#5B6B7F] focus:border-[#0A6A90] focus:bg-white aria-invalid:border-[#B4500A] aria-invalid:bg-[#FFF4EB]";

export interface FieldControlProps {
  id: string;
  "aria-invalid": true | undefined;
  "aria-describedby": string | undefined;
}

interface FieldProps {
  id: string;
  label: ReactNode;
  required?: boolean;
  hint?: ReactNode;
  error?: string | null;
  className?: string;
  children: (control: FieldControlProps) => ReactNode;
}

/** A label, its control, and the hint or error that a screen reader hears with it. */
export function Field({ id, label, required, hint, error, className, children }: FieldProps) {
  const noteId = `${id}-note`;
  return (
    <div className={cn("min-w-0", className)}>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-[#0D2842]">
        {label}
        {required ? (
          <span className="text-[#B4500A]" aria-hidden="true">
            {" "}
            *
          </span>
        ) : null}
      </label>
      {children({
        id,
        "aria-invalid": error ? true : undefined,
        "aria-describedby": error || hint ? noteId : undefined,
      })}
      {error ? (
        <p id={noteId} role="alert" className="m-0 mt-1.5 text-sm font-medium text-[#B4500A]">
          {error}
        </p>
      ) : hint ? (
        <p id={noteId} className="m-0 mt-1.5 text-xs leading-relaxed text-[#4A5B70]">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

/** Moves to the first field that needs attention after a failed submit. */
export function focusFirstInvalid(form: HTMLFormElement | null) {
  requestAnimationFrame(() => {
    const target = form?.querySelector<HTMLElement>('[aria-invalid="true"]');
    target?.focus();
    target?.scrollIntoView({ block: "center" });
  });
}
