"use client";

import { useRef, useState } from "react";
import { ActionButton } from "@/components/ui/action-button";
import { controlClass, Field, focusFirstInvalid } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import type { StartPlan } from "../_hooks/useCompanies";

const PLAN_HINT: Record<StartPlan, string> = {
  trial_1: "The building can start at once.",
  trial_2: "The building can start at once.",
  basic: "The first month is active. No payment is recorded.",
  none: "The company starts hard locked. Remove the hard lock and unlock it to let people in.",
};

export function AddCompanyModal({
  busy,
  onCreate,
  onClose,
}: {
  busy: boolean;
  onCreate: (name: string, plan: StartPlan) => Promise<boolean>;
  onClose: () => void;
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const [name, setName] = useState("");
  const [plan, setPlan] = useState<StartPlan>("trial_1");
  const [error, setError] = useState<string | null>(null);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!name.trim()) {
      setError("Enter the name of the company or building.");
      focusFirstInvalid(formRef.current);
      return;
    }
    if (await onCreate(name.trim(), plan)) onClose();
  };

  return (
    <Modal title="Add a company" onClose={onClose} busy={busy} closeOnBackdrop={false}>
      <form ref={formRef} onSubmit={submit} className="space-y-4" noValidate>
        <Field id="company-name" label="Company or building name" required error={error}>
          {(control) => (
            <input
              {...control}
              aria-required="true"
              autoFocus
              autoComplete="off"
              maxLength={160}
              placeholder="Skyline Towers"
              value={name}
              onChange={(event) => {
                setName(event.target.value);
                setError(null);
              }}
              className={controlClass}
            />
          )}
        </Field>
        <Field id="company-plan" label="Starts with" hint={PLAN_HINT[plan]}>
          {(control) => (
            <select
              {...control}
              value={plan}
              onChange={(event) => setPlan(event.target.value as StartPlan)}
              className={controlClass}
            >
              <option value="trial_1">Free trial, 1 month</option>
              <option value="trial_2">Free trial, 2 months</option>
              <option value="basic">Basic plan</option>
              <option value="none">No trial (hard locked)</option>
            </select>
          )}
        </Field>
        <ActionButton
          type="submit"
          size="lg"
          className="w-full"
          busy={busy}
          busyLabel="Creating..."
        >
          Add company
        </ActionButton>
      </form>
    </Modal>
  );
}
