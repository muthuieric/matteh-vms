"use client";

import { Keyboard, QrCode, ScanLine, UserPlus } from "lucide-react";
import { ActionButton } from "@/components/ui/action-button";

interface HeaderActionsProps {
  onShowQr: () => void;
  onScanPass: () => void;
  onAddVisitor: () => void;
  onShowShortcuts: () => void;
}

/** The two actions of a busy gate come first and fill the width of a phone. */
export function HeaderActions({
  onShowQr,
  onScanPass,
  onAddVisitor,
  onShowShortcuts,
}: HeaderActionsProps) {
  return (
    <div className="grid w-full grid-cols-2 gap-2.5 sm:flex sm:w-auto sm:flex-wrap">
      <ActionButton tone="accent" size="lg" onClick={onAddVisitor}>
        <UserPlus aria-hidden="true" /> New visitor
      </ActionButton>
      <ActionButton tone="secondary" size="lg" onClick={onScanPass}>
        <ScanLine aria-hidden="true" /> Scan pass
      </ActionButton>
      <ActionButton
        tone="onDark"
        size="lg"
        onClick={onShowQr}
        className="col-span-2 sm:col-span-1"
      >
        <QrCode aria-hidden="true" /> Show gate QR
      </ActionButton>
      <ActionButton
        tone="onDark"
        size="lg"
        onClick={onShowShortcuts}
        aria-label="Keyboard shortcuts"
        title="Keyboard shortcuts (?)"
        className="hidden px-4 lg:inline-flex"
      >
        <Keyboard aria-hidden="true" />
      </ActionButton>
    </div>
  );
}
