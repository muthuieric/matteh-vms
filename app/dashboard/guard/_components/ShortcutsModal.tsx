"use client";

import { Modal } from "@/components/ui/modal";

const SHORTCUTS = [
  ["N", "New visitor"],
  ["S", "Scan a visitor pass"],
  ["F", "Search"],
  ["Q", "Show the gate QR code"],
  ["R", "Reload the list"],
  ["1", "Show all visitors"],
  ["2", "Show waiting visitors"],
  ["3", "Show visitors inside"],
  ["?", "Show this list"],
  ["Esc", "Close a window"],
];

export function ShortcutsModal({ onClose }: { onClose: () => void }) {
  return (
    <Modal title="Keyboard shortcuts" onClose={onClose}>
      <dl className="m-0 grid grid-cols-1 gap-x-6 gap-y-2.5 sm:grid-cols-2">
        {SHORTCUTS.map(([key, action]) => (
          <div key={key} className="flex items-center gap-3">
            <dt>
              <kbd className="inline-block min-w-11 rounded border-b-2 border-b-[#F68220] bg-[#0D2842] px-2.5 py-1 text-center font-mono text-xs text-white">
                {key}
              </kbd>
            </dt>
            <dd className="m-0 text-sm text-[#0D2842]">{action}</dd>
          </div>
        ))}
      </dl>
    </Modal>
  );
}
