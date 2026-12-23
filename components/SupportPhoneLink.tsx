import { PhoneCall } from "lucide-react";
import { actionButtonClass } from "@/components/ui/action-button";
import { BRAND_NAME, BRAND_SUPPORT_PHONE, BRAND_SUPPORT_PHONE_LABEL } from "@/lib/brand";

/** Calls the support line. As a button it stands alone; otherwise it is part of a sentence. */
export function SupportPhoneLink({ button = false }: { button?: boolean }) {
  const href = `tel:${BRAND_SUPPORT_PHONE}`;
  if (button) {
    return (
      <a href={href} className={actionButtonClass("secondary")}>
        <PhoneCall aria-hidden="true" /> Call {BRAND_NAME}: {BRAND_SUPPORT_PHONE_LABEL}
      </a>
    );
  }
  return (
    <a href={href} className="whitespace-nowrap font-semibold text-[#0A6A90] underline">
      {BRAND_SUPPORT_PHONE_LABEL}
    </a>
  );
}
