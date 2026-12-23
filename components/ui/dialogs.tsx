"use client";

import { useState, type FormEvent } from "react";
import { ActionButton } from "@/components/ui/action-button";
import { Field, controlClass } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";

/** Runs a dialog's action once: further clicks wait, and the dialog closes when it ends. */
function useDialogAction(onClose: () => void) {
  const [busy, setBusy] = useState(false);
  const run = async (action: () => void | Promise<unknown>) => {
    if (busy) return;
    setBusy(true);
    try {
      await action();
    } finally {
      setBusy(false);
      onClose();
    }
  };
  return { busy, run };
}

interface ConfirmDialogProps {
  isOpen: boolean;
  title: string;
  description?: string;
  confirmLabel?: string;
  busyLabel?: string;
  cancelLabel?: string;
  /** For actions that remove something or cut off access. */
  destructive?: boolean;
  /** Return the promise to keep the dialog open, with a spinner, until it settles. */
  onConfirm: () => void | Promise<unknown>;
  onClose: () => void;
}

export function ConfirmDialog({ isOpen, ...props }: ConfirmDialogProps) {
  return isOpen ? <OpenConfirmDialog {...props} /> : null;
}

function OpenConfirmDialog({
  title,
  description,
  confirmLabel = "Confirm",
  busyLabel = "Working...",
  cancelLabel = "Cancel",
  destructive = false,
  onConfirm,
  onClose,
}: Omit<ConfirmDialogProps, "isOpen">) {
  const { busy, run } = useDialogAction(onClose);
  return (
    <Modal
      role="alertdialog"
      eyebrow="Please confirm"
      title={title}
      onClose={onClose}
      busy={busy}
      footer={
        <>
          <ActionButton tone="secondary" onClick={onClose} disabled={busy} autoFocus>
            {cancelLabel}
          </ActionButton>
          <ActionButton
            tone={destructive ? "danger" : "primary"}
            onClick={() => void run(onConfirm)}
            busy={busy}
            busyLabel={busyLabel}
          >
            {confirmLabel}
          </ActionButton>
        </>
      }
    >
      {description && <p className="m-0 text-sm leading-relaxed text-[#26384D]">{description}</p>}
    </Modal>
  );
}

interface PromptDialogProps {
  isOpen: boolean;
  title: string;
  label: string;
  placeholder?: string;
  value?: string;
  confirmLabel?: string;
  /** When set, confirming is possible only after exactly this has been typed. */
  mustMatch?: string;
  destructive?: boolean;
  onConfirm: (value: string) => void | Promise<unknown>;
  onClose: () => void;
}

export function PromptDialog({ isOpen, ...props }: PromptDialogProps) {
  return isOpen ? <OpenPromptDialog {...props} /> : null;
}

function OpenPromptDialog({
  title,
  label,
  placeholder,
  value = "",
  confirmLabel = "Confirm",
  mustMatch,
  destructive = false,
  onConfirm,
  onClose,
}: Omit<PromptDialogProps, "isOpen">) {
  const [inputValue, setInputValue] = useState(value);
  const { busy, run } = useDialogAction(onClose);
  const ready = mustMatch === undefined ? inputValue.trim() !== "" : inputValue === mustMatch;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (ready) void run(() => onConfirm(inputValue));
  };

  return (
    <Modal title={title} onClose={onClose} busy={busy} closeOnBackdrop={false}>
      <form onSubmit={submit} className="space-y-5">
        <Field
          id="prompt-input"
          label={label}
          hint={mustMatch === undefined ? undefined : `Type it exactly: ${mustMatch}`}
        >
          {(control) => (
            <input
              {...control}
              autoFocus
              autoComplete="off"
              placeholder={placeholder}
              value={inputValue}
              onChange={(event) => setInputValue(event.target.value)}
              className={controlClass}
            />
          )}
        </Field>
        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <ActionButton tone="secondary" onClick={onClose} disabled={busy}>
            Cancel
          </ActionButton>
          <ActionButton
            type="submit"
            tone={destructive ? "danger" : "primary"}
            disabled={!ready}
            busy={busy}
            busyLabel="Working..."
          >
            {confirmLabel}
          </ActionButton>
        </div>
      </form>
    </Modal>
  );
}
