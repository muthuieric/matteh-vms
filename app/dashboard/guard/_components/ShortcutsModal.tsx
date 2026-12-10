"use client";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Keyboard, X } from "lucide-react";

type Shortcut = { key: string; description: string };

interface ShortcutsModalProps {
  isOpen: boolean;
  shortcuts: Shortcut[];
  onClose: () => void;
}

export function ShortcutsModal({ isOpen, shortcuts, onClose }: ShortcutsModalProps) {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 bg-[#0D2842]/75 z-[70] flex items-center justify-center p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <Card
        className="w-full max-w-md shadow-2xl relative border border-[#DCE2EA] rounded-[12px] overflow-hidden bg-[#FFFFFF]"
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
            NAVIGATION
          </p>
          <CardTitle className="text-2xl font-bold text-[#0D2842] tracking-tight flex items-center justify-center gap-2">
            <Keyboard className="w-5 h-5 text-[#F68220]" /> Keyboard Shortcuts
          </CardTitle>
        </CardHeader>
        <CardContent className="p-6 space-y-4">
          <div className="grid grid-cols-2 gap-3">
            {shortcuts.map(({ key, description }) => (
              <div key={key} className="flex items-center gap-3 p-3 bg-[#F5F7FA] rounded-lg border border-[#DCE2EA]">
                <kbd className="px-2.5 py-1 bg-[#0D2842] text-white text-xs font-mono rounded border-b-2 border-b-[#F68220] min-w-[44px] text-center">
                  {key}
                </kbd>
                <span className="text-xs font-medium text-[#0D2842]">{description}</span>
              </div>
            ))}
          </div>
          <p className="text-xs text-[#4A5B70] text-center pt-3 border-t border-[#DCE2EA]">
            Press{" "}
            <kbd className="px-1.5 py-0.5 bg-[#E8EEF4] rounded text-[#0D2842] font-mono">
              ?
            </kbd>{" "}
            to toggle this help
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
