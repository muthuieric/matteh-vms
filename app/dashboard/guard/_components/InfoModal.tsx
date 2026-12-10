"use client";

import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { ShieldCheck, Clock, X } from "lucide-react";

type Visitor = {
  id: string;
  name: string;
  host_name?: string;
  host_confirmed?: boolean;
  purpose?: string;
  vehicle_reg?: string;
  custom_data?: Record<string, string>;
};

interface InfoModalProps {
  visitor: Visitor | null;
  customFieldLabels: Record<string, string>;
  onClose: () => void;
}

export function InfoModal({ visitor, customFieldLabels, onClose }: InfoModalProps) {
  if (!visitor) return null;

  return (
    <div className="fixed inset-0 bg-[#0D2842]/75 z-[70] flex items-center justify-center p-4 backdrop-blur-xs">
      <Card className="w-full max-w-sm shadow-2xl relative border border-[#DCE2EA] rounded-[12px] overflow-hidden bg-[#FFFFFF] max-h-[80vh] overflow-y-auto">
        <button
          type="button"
          onClick={onClose}
          className="absolute top-4 right-4 text-[#4A5B70] hover:text-[#0D2842] bg-[#F5F7FA] hover:bg-[#E8EEF4] rounded-lg p-1.5 transition-colors cursor-pointer"
        >
          <X size={18} />
        </button>
        <CardHeader className="pt-8 pb-4 border-b border-[#DCE2EA]">
          <p className="text-[11px] font-semibold tracking-[0.14em] text-[#0A6A90] uppercase">
            Visitor Record
          </p>
          <CardTitle className="text-xl font-bold text-[#0D2842]">Visit Details</CardTitle>
          <CardDescription className="text-[#4A5B70]">
            Extra information provided by {visitor.name}.
          </CardDescription>
        </CardHeader>
        <CardContent className="p-6 space-y-5 bg-[#F5F7FA]">
          {visitor.host_name && (
            <div>
              <p className="text-xs font-semibold text-[#0A6A90] uppercase tracking-[0.12em] mb-1">
                Host Name
              </p>
              <p className="font-semibold text-[#0D2842] text-base">
                {visitor.host_name}
              </p>
            </div>
          )}

          {visitor.host_name && (
            <div>
              <p className="text-xs font-semibold text-[#0A6A90] uppercase tracking-[0.12em] mb-1">
                Host Status
              </p>
              {visitor.host_confirmed ? (
                <div className="flex items-center text-[#0A6A90] font-semibold text-sm mt-1">
                  <ShieldCheck className="w-5 h-5 mr-1.5" />
                  Host confirmed arrival
                </div>
              ) : (
                <div className="flex items-center text-[#B4500A] font-semibold text-sm mt-1">
                  <Clock className="w-5 h-5 mr-1.5 text-[#F68220]" />
                  Pending host confirmation
                </div>
              )}
            </div>
          )}

          {visitor.purpose && (
            <div>
              <p className="text-xs font-semibold text-[#0A6A90] uppercase tracking-[0.12em] mb-1">
                Purpose of Visit
              </p>
              <p className="font-medium text-[#0D2842] text-base">
                {visitor.purpose}
              </p>
            </div>
          )}

          {visitor.vehicle_reg && (
            <div>
              <p className="text-xs font-semibold text-[#0A6A90] uppercase tracking-[0.12em] mb-1">
                Vehicle Registration
              </p>
              <p className="font-mono font-semibold text-[#0D2842] text-base">
                {visitor.vehicle_reg}
              </p>
            </div>
          )}

          {visitor.custom_data &&
            Object.entries(visitor.custom_data).map(([fieldId, value]) => {
              if (
                typeof value !== "string" ||
                value.trim() === ""
              ) {
                return null;
              }
              const label = customFieldLabels[fieldId] || "Custom Field";
              return (
                <div key={fieldId}>
                  <p className="text-xs font-semibold text-[#0A6A90] uppercase tracking-[0.12em] mb-1">
                    {label}
                  </p>
                  <p className="font-medium text-[#0D2842] text-base">{value}</p>
                </div>
              );
            })}
        </CardContent>
      </Card>
    </div>
  );
}
