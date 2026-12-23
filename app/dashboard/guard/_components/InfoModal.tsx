"use client";

import type { ReactNode } from "react";
import { Clock, ShieldCheck } from "lucide-react";
import { StatusBadge } from "@/components/ui/list-tools";
import { Modal } from "@/components/ui/modal";
import type { GateVisitor } from "@/lib/visitors/types";

function Detail({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="py-3">
      <dt className="text-sm text-[#4A5B70]">{label}</dt>
      <dd className="m-0 mt-0.5 break-words text-base font-semibold text-[#0D2842]">{children}</dd>
    </div>
  );
}

export function InfoModal({
  visitor,
  customFieldLabels,
  onClose,
}: {
  visitor: GateVisitor;
  customFieldLabels: Record<string, string>;
  onClose: () => void;
}) {
  return (
    <Modal eyebrow="Visit details" title={visitor.name} onClose={onClose}>
      <dl className="-my-3 m-0 divide-y divide-[#DCE2EA]">
        {visitor.host_name && (
          <Detail label="Host">
            <span className="flex flex-wrap items-center gap-2">
              {visitor.host_name}
              {visitor.host_confirmed ? (
                <StatusBadge tone="good">
                  <ShieldCheck aria-hidden="true" /> Host confirmed arrival
                </StatusBadge>
              ) : (
                <StatusBadge tone="waiting">
                  <Clock aria-hidden="true" /> Host has not confirmed yet
                </StatusBadge>
              )}
            </span>
          </Detail>
        )}
        {visitor.purpose && <Detail label="Purpose">{visitor.purpose}</Detail>}
        {visitor.vehicle_reg && <Detail label="Vehicle">{visitor.vehicle_reg}</Detail>}
        {Object.entries(visitor.custom_data ?? {}).map(([fieldId, value]) =>
          typeof value === "string" && value.trim() ? (
            <Detail key={fieldId} label={customFieldLabels[fieldId] || "Other detail"}>
              {value}
            </Detail>
          ) : null
        )}
      </dl>
    </Modal>
  );
}
