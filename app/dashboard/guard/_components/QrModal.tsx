"use client";

import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import Image from "next/image";
import { Printer, X } from "lucide-react";

interface QrModalProps {
  isOpen: boolean;
  companyId: string;
  guardGateId: string | null;
  guardGateName: string;
  onClose: () => void;
  onCopyLink: () => void;
  onPrintQr: () => void;
}

export function QrModal({
  isOpen,
  companyId,
  guardGateId,
  guardGateName,
  onClose,
  onCopyLink,
  onPrintQr,
}: QrModalProps) {
  if (!isOpen || !companyId) return null;

  return (
    <div
      className="fixed inset-0 bg-[#0D2842]/75 z-[70] flex items-center justify-center p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <Card
        className="w-full max-w-sm shadow-2xl relative border border-[#DCE2EA] rounded-[12px] overflow-hidden bg-[#FFFFFF]"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          className="absolute top-4 right-4 text-[#4A5B70] hover:text-[#0D2842] bg-[#F5F7FA] hover:bg-[#E8EEF4] rounded-lg p-1.5 transition-colors cursor-pointer"
        >
          <X size={18} />
        </button>
        <CardHeader className="pt-8 pb-2 text-center">
          <p className="text-[11px] font-semibold tracking-[0.14em] text-[#0A6A90] uppercase">
            {guardGateName}
          </p>
          <CardTitle className="text-2xl font-bold text-[#0D2842] tracking-tight">
            Scan to Register
          </CardTitle>
          <CardDescription className="text-[#4A5B70]">
            Visitor Self-Check-In
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col items-center justify-center p-6 space-y-6">
          <div className="p-4 bg-[#FFFFFF] border border-[#DCE2EA] rounded-xl">
            <Image
              src={`https://api.qrserver.com/v1/create-qr-code/?size=250x250&data=${encodeURIComponent(
                `${window.location.origin}/${companyId}/gate${guardGateId ? `?gateId=${guardGateId}` : ""}`
              )}`}
              alt="Check-in QR Code"
              width={250}
              height={250}
              className="rounded-lg"
              unoptimized
            />
          </div>
          <p className="text-sm text-[#4A5B70] text-center max-w-[260px]">
            Have the visitor scan this code with their phone camera to open the registration form.
          </p>
          <div className="flex gap-3 w-full">
            <Button
              variant="outline"
              className="flex-1 h-11 rounded-lg border-[#0D2842] text-[#0D2842] font-semibold"
              onClick={onCopyLink}
            >
              Copy Link
            </Button>
            <button
              type="button"
              className="flex-1 h-11 rounded-lg bg-[#0D2842] hover:bg-[#0A7BA7] text-white text-sm font-semibold border-b-4 border-b-[#F68220] inline-flex items-center justify-center transition-colors cursor-pointer"
              onClick={onPrintQr}
            >
              <Printer className="w-4 h-4 mr-2 text-[#F68220]" /> Print QR
            </button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
