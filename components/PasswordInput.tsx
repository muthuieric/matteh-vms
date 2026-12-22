"use client";

import { useState, type ComponentProps, type ReactNode } from "react";
import { Eye, EyeOff } from "lucide-react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

type PasswordInputProps = Omit<ComponentProps<typeof Input>, "type"> & {
  leadingIcon?: ReactNode;
  toggleButtonClassName?: string;
  toggleIconClassName?: string;
};

export function PasswordInput({
  className,
  leadingIcon,
  toggleButtonClassName,
  toggleIconClassName,
  disabled,
  ...props
}: PasswordInputProps) {
  const [visible, setVisible] = useState(false);

  return (
    <div className="relative">
      {leadingIcon && (
        <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#4A5B70]">
          {leadingIcon}
        </span>
      )}
      <Input
        {...props}
        disabled={disabled}
        type={visible ? "text" : "password"}
        className={cn("pr-10", leadingIcon && "pl-10", className)}
      />
      <button
        type="button"
        disabled={disabled}
        onClick={() => setVisible((current) => !current)}
        aria-pressed={visible}
        aria-label={visible ? "Hide password" : "Show password"}
        className={cn(
          "absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-[#4A5B70] hover:text-[#0D2842] cursor-pointer disabled:cursor-not-allowed",
          toggleButtonClassName
        )}
      >
        {visible ? (
          <EyeOff className={cn("h-4 w-4", toggleIconClassName)} />
        ) : (
          <Eye className={cn("h-4 w-4", toggleIconClassName)} />
        )}
      </button>
    </div>
  );
}
