import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** The navy page with one white card that visitors and hosts see on their phones. */
export function PublicPage({
  eyebrow,
  title,
  description,
  icon,
  children,
  footer,
  className,
}: {
  eyebrow?: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  icon?: ReactNode;
  children?: ReactNode;
  footer?: ReactNode;
  className?: string;
}) {
  return (
    <main className="relative flex min-h-dvh flex-col items-center justify-start overflow-hidden bg-[#0D2842] p-3 py-4 sm:justify-center sm:p-6">
      <section className="relative z-10 w-full max-w-md overflow-hidden rounded-[16px] border-t-8 border-t-[#F68220] bg-white text-[#26384D]">
        <div className="border-b border-[#DCE2EA] bg-[#F8FAFC] px-5 py-5 text-center">
          {icon && (
            <span className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#E6F4F9] text-[#0A6A90] [&_svg]:h-8 [&_svg]:w-8">
              {icon}
            </span>
          )}
          {eyebrow && <p className="m-0 text-sm font-semibold text-[#0A6A90]">{eyebrow}</p>}
          <h1 className="m-0 mt-0.5 break-words text-2xl font-bold tracking-tight text-[#0D2842]">
            {title}
          </h1>
          {description && (
            <p className="m-0 mt-1.5 text-sm leading-relaxed text-[#4A5B70]">{description}</p>
          )}
        </div>
        {children && <div className={cn("space-y-4 p-5 sm:p-6", className)}>{children}</div>}
      </section>
      {footer && (
        <div data-surface="dark" className="relative z-10 mt-5 text-center text-sm text-[#C9D3DF]">
          {footer}
        </div>
      )}
    </main>
  );
}
