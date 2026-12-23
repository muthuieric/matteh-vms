"use client";

import { Copy, Printer } from "lucide-react";
import { QrImage } from "@/components/QrImage";
import { ActionButton } from "@/components/ui/action-button";
import { Modal } from "@/components/ui/modal";

interface QrModalProps {
  link: string;
  gateName: string;
  onClose: () => void;
  onCopyLink: () => void;
  onPrintQr: () => void;
}

export function QrModal({ link, gateName, onClose, onCopyLink, onPrintQr }: QrModalProps) {
  return (
    <Modal
      eyebrow={gateName}
      title="Scan to register"
      onClose={onClose}
      size="sm"
      footer={
        <>
          <ActionButton tone="secondary" onClick={onCopyLink} className="flex-1">
            <Copy aria-hidden="true" /> Copy link
          </ActionButton>
          <ActionButton onClick={onPrintQr} className="flex-1">
            <Printer aria-hidden="true" /> Print
          </ActionButton>
        </>
      }
    >
      <div className="mx-auto w-fit rounded-xl border border-[#DCE2EA] bg-white p-3">
        <QrImage
          value={link}
          alt="QR code of the visitor registration page"
          size={250}
          className="h-[250px] w-[250px]"
        />
      </div>
      <p className="m-0 mt-4 text-center text-sm text-[#4A5B70]">
        The visitor scans this with their phone camera and fills in the form.
      </p>
    </Modal>
  );
}
