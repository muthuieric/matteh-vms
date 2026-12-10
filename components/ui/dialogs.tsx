"use client";

import { useRef, useState } from "react";
import { X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

interface ConfirmDialogProps {
  isOpen: boolean;
  title: string;
  description?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  onConfirm: () => void;
  onClose: () => void;
}

export function ConfirmDialog({
  isOpen,
  title,
  description,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  onConfirm,
  onClose,
}: ConfirmDialogProps) {
  const closeRef = useRef<HTMLButtonElement>(null);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center p-4 pointer-events-auto"
      onClick={onClose}
    >
      <div
        className="fixed inset-0 bg-[#0D2842]/70 backdrop-blur-sm"
        aria-hidden="true"
      />
      <div
        className="relative z-10 w-full max-w-md rounded-[12px] border border-[#DCE2EA] bg-[#FFFFFF] text-[#26384D] shadow-2xl pointer-events-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="bg-[#0D2842] text-white px-6 py-5 border-b-4 border-b-[#F68220] relative flex items-center justify-between">
          <div>
            <p className="m-0 text-[10px] font-semibold tracking-[0.14em] text-[#F68220] uppercase">
              CONFIRM ACTION
            </p>
            <h2 className="m-0 mt-1 text-xl font-bold text-white">{title}</h2>
          </div>
          <button
            type="button"
            ref={closeRef}
            onClick={onClose}
            className="absolute top-4 right-4 text-[#C9D3DF] hover:text-white bg-white/10 hover:bg-white/20 rounded-lg p-1.5 transition-colors cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        {description && (
          <div className="px-6 py-4 text-[#4A5B70] text-sm leading-relaxed">
            {description}
          </div>
        )}

        <div className="px-6 py-4 flex justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center justify-center h-10 px-5 rounded-lg border border-[#C3CCD8] bg-[#FFFFFF] text-[#0D2842] text-sm font-semibold hover:bg-[#F8FAFC] transition-colors cursor-pointer"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={() => {
              onConfirm();
              onClose();
            }}
            className="inline-flex items-center justify-center h-10 px-5 rounded-lg bg-[#0D2842] hover:bg-[#0A7BA7] text-white text-sm font-semibold border-0 border-b-4 border-b-[#F68220] transition-colors cursor-pointer"
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

interface PromptDialogProps {
  isOpen: boolean;
  title: string;
  label: string;
  placeholder?: string;
  value?: string;
  onConfirm: (value: string) => void;
  onClose: () => void;
}

export function PromptDialog({
  isOpen,
  title,
  label,
  placeholder,
  value = "",
  onConfirm,
  onClose,
}: PromptDialogProps) {
  const [inputValue, setInputValue] = useState(value);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center p-4 pointer-events-auto"
      onClick={onClose}
    >
      <div
        className="fixed inset-0 bg-[#0D2842]/70 backdrop-blur-sm"
        aria-hidden="true"
      />
      <div
        className="relative z-10 w-full max-w-md rounded-[12px] border border-[#DCE2EA] bg-[#FFFFFF] text-[#26384D] shadow-2xl pointer-events-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="bg-[#0D2842] text-white px-6 py-5 border-b-4 border-b-[#F68220] relative flex items-center justify-between">
          <div>
            <p className="m-0 text-[10px] font-semibold tracking-[0.14em] text-[#F68220] uppercase">
              ENTER VALUE
            </p>
            <h2 className="m-0 mt-1 text-xl font-bold text-white">{title}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="absolute top-4 right-4 text-[#C9D3DF] hover:text-white bg-white/10 hover:bg-white/20 rounded-lg p-1.5 transition-colors cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        <div className="px-6 py-4 space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="prompt-input" className="text-[14px] font-medium text-[#0D2842]">
              {label}
            </Label>
            <Input
              id="prompt-input"
              autoFocus
              placeholder={placeholder}
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              className="h-[46px] rounded-lg border-[#C3CCD8] text-[#0D2842] bg-[#F8FAFC] focus:bg-white"
            />
          </div>

          <div className="flex justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center justify-center h-10 px-5 rounded-lg border border-[#C3CCD8] bg-[#FFFFFF] text-[#0D2842] text-sm font-semibold hover:bg-[#F8FAFC] transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                onConfirm(inputValue);
                onClose();
              }}
              className="inline-flex items-center justify-center h-10 px-5 rounded-lg bg-[#0D2842] hover:bg-[#0A7BA7] text-white text-sm font-semibold border-0 border-b-4 border-b-[#F68220] transition-colors cursor-pointer"
            >
              Confirm
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
