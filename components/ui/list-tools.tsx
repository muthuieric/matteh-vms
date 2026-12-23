"use client";

import type { ReactNode, Ref } from "react";
import { Search } from "lucide-react";
import { controlClass } from "@/components/ui/field";
import { cn } from "@/lib/utils";

export function SearchField({
  id,
  label,
  placeholder,
  value,
  onChange,
  inputRef,
  className,
}: {
  id: string;
  /** Read by screen readers; the placeholder disappears while typing. */
  label: string;
  placeholder?: string;
  value: string;
  onChange: (value: string) => void;
  inputRef?: Ref<HTMLInputElement>;
  className?: string;
}) {
  return (
    <div className={cn("relative", className)}>
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <Search
        className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#4A5B70]"
        aria-hidden="true"
      />
      <input
        ref={inputRef}
        id={id}
        type="search"
        autoComplete="off"
        placeholder={placeholder ?? label}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className={cn(controlClass, "h-11 pl-10 text-sm")}
      />
    </div>
  );
}

/** A row of choices where one is always on. */
export function FilterButtons<T extends string>({
  label,
  options,
  value,
  onChange,
  className,
}: {
  label: string;
  options: readonly { value: T; label: ReactNode }[];
  value: T;
  onChange: (value: T) => void;
  className?: string;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className={cn(
        "flex flex-wrap gap-1 rounded-lg border border-[#DCE2EA] bg-[#F5F7FA] p-1",
        className
      )}
    >
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={option.value === value}
          onClick={() => onChange(option.value)}
          className={cn(
            "min-h-10 flex-1 cursor-pointer whitespace-nowrap rounded-md px-3.5 text-sm font-medium transition-colors",
            option.value === value
              ? "bg-[#0D2842] text-white"
              : "text-[#4A5B70] hover:bg-white hover:text-[#0D2842]"
          )}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

const BADGE = {
  waiting: "border-[#F68220]/40 bg-[#FFF4EB] text-[#B4500A]",
  good: "border-[#0A6A90]/25 bg-[#E6F4F9] text-[#0A6A90]",
  neutral: "border-[#C3CCD8] bg-[#E8EEF4] text-[#26384D]",
  bad: "border-[#B4500A] bg-[#B4500A] text-white",
} as const;

export type BadgeTone = keyof typeof BADGE;

/** A status in words; the colour only supports it. */
export function StatusBadge({ tone, children }: { tone: BadgeTone; children: ReactNode }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border px-2.5 py-1 text-xs font-semibold [&_svg]:h-3.5 [&_svg]:w-3.5",
        BADGE[tone]
      )}
    >
      {children}
    </span>
  );
}

/** The white box that holds a list, with its title and tools. */
export function Panel({
  title,
  description,
  tools,
  children,
  className,
}: {
  title: ReactNode;
  description?: ReactNode;
  tools?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      className={cn("overflow-hidden rounded-[12px] border border-[#DCE2EA] bg-white", className)}
    >
      <div className="flex flex-col gap-3 border-b border-[#DCE2EA] px-4 py-4 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0">
          <h2 className="m-0 text-lg font-bold text-[#0D2842]">{title}</h2>
          {description && <p className="m-0 mt-0.5 text-sm text-[#4A5B70]">{description}</p>}
        </div>
        {tools && <div className="flex flex-col gap-3 sm:flex-row sm:items-center">{tools}</div>}
      </div>
      {children}
    </section>
  );
}
