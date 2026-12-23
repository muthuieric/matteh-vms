"use client";

import { Button } from "@/components/ui/button";
import { LogOut, QrCode, ScanLine, UserPlus, Keyboard } from "lucide-react";

interface HeaderActionsProps {
  onLogout: () => void;
  onShowQr: () => void;
  onScanPass: () => void;
  onAddVisitor: () => void;
  onShowShortcuts: () => void;
  isLocked: boolean;
}

export function HeaderActions({
  onLogout,
  onShowQr,
  onScanPass,
  onAddVisitor,
  onShowShortcuts,
  isLocked,
}: HeaderActionsProps) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <Button
        variant="outline"
        onClick={onLogout}
        className="h-10 px-4 rounded-lg border-white/25 bg-white/5 text-white hover:bg-white/15 hover:text-white"
      >
        <LogOut className="w-4 h-4 mr-2" /> Sign out
      </Button>
      <Button
        variant="outline"
        onClick={onShowQr}
        className="h-10 px-4 rounded-lg border-white/25 bg-[#FFFFFF] text-[#0D2842] font-semibold hover:bg-[#E8EEF4]"
      >
        <QrCode className="w-4 h-4 mr-2 text-[#0A6A90]" /> Show QR
      </Button>
      {!isLocked && (
        <Button
          variant="outline"
          onClick={onScanPass}
          className="h-10 px-4 rounded-lg border-white/25 bg-[#FFFFFF] text-[#0D2842] font-semibold hover:bg-[#E8EEF4]"
        >
          <ScanLine className="w-4 h-4 mr-2 text-[#0A6A90]" /> Scan pass
        </Button>
      )}
      {!isLocked && (
        <button
          type="button"
          onClick={onAddVisitor}
          className="inline-flex items-center justify-center h-10 px-5 rounded-lg bg-[#0D2842] text-white text-sm font-semibold border-0 border-b-4 border-b-[#F68220] hover:bg-[#0A7BA7] transition-colors cursor-pointer"
        >
          <UserPlus className="w-4 h-4 mr-2 text-[#F68220]" /> New visitor
        </button>
      )}
      <button
        type="button"
        onClick={onShowShortcuts}
        className="inline-flex items-center justify-center h-10 w-10 rounded-lg border border-white/20 bg-white/5 text-[#C9D3DF] hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
        title="Keyboard shortcuts (?)"
        aria-label="Keyboard shortcuts"
      >
        <Keyboard className="w-4 h-4" />
      </button>
    </div>
  );
}
