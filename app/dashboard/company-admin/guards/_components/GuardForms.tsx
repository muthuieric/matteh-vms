"use client";

import { useRef, useState } from "react";
import { PasswordInput } from "@/components/PasswordInput";
import { PasswordRuleChecklist } from "@/components/PasswordRuleChecklist";
import { ActionButton } from "@/components/ui/action-button";
import { controlClass, Field, focusFirstInvalid } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import { validatePassword } from "@/lib/policy";
import type { Gate, GuardProfile, NewGuard } from "../_hooks/useGuards";

const passwordProblem = (password: string) => {
  const check = validatePassword(password);
  return check.valid ? undefined : check.error || "Choose a stronger password.";
};

function PasswordField({
  value,
  error,
  autoFocus,
  onChange,
}: {
  value: string;
  error?: string;
  autoFocus?: boolean;
  onChange: (value: string) => void;
}) {
  return (
    <div>
      <Field
        id="guard-password"
        label="Password"
        required
        error={error}
        hint="Give it to the guard yourself. It is not sent to them."
      >
        {(control) => (
          <PasswordInput
            {...control}
            autoFocus={autoFocus}
            aria-required="true"
            autoComplete="new-password"
            value={value}
            onChange={(event) => onChange(event.target.value)}
            className={controlClass}
          />
        )}
      </Field>
      <PasswordRuleChecklist password={value} />
    </div>
  );
}

/** Creates a guard account, or edits one when `guard` is given. */
export function GuardModal({
  guard,
  gates,
  busy,
  onClose,
  onCreate,
  onUpdate,
}: {
  guard: GuardProfile | null;
  gates: Gate[];
  busy: boolean;
  onClose: () => void;
  onCreate: (guard: NewGuard) => void;
  onUpdate: (changes: { fullName: string; phone: string; gateId: string | null }) => void;
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const [form, setForm] = useState({
    name: guard?.full_name ?? "",
    email: "",
    phone: guard?.phone ?? "",
    password: "",
    gateId: guard?.gate_id ?? "",
  });
  const [errors, setErrors] = useState<Partial<Record<keyof typeof form, string>>>({});
  const set = (field: keyof typeof form, value: string) => {
    setForm((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: undefined }));
  };

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (busy) return;
    const problems: typeof errors = {};
    if (!form.name.trim()) problems.name = "Enter the guard's name.";
    if (!guard) {
      if (!/^\S+@\S+\.\S+$/.test(form.email.trim())) {
        problems.email = "Enter the full email address the guard signs in with.";
      }
      if (!form.phone.trim()) problems.phone = "Enter the guard's phone number.";
      problems.password = passwordProblem(form.password);
      if (!problems.password) delete problems.password;
    }
    setErrors(problems);
    if (Object.keys(problems).length > 0) {
      focusFirstInvalid(formRef.current);
      return;
    }
    const changes = {
      fullName: form.name.trim(),
      phone: form.phone.trim(),
      gateId: form.gateId || null,
    };
    if (guard) onUpdate(changes);
    else onCreate({ ...changes, email: form.email.trim(), password: form.password });
  };

  return (
    <Modal
      eyebrow="Security team"
      title={guard ? `Edit ${guard.full_name}` : "Add a guard"}
      description={guard ? undefined : "The guard signs in at the gate with this email and password."}
      onClose={onClose}
      busy={busy}
      closeOnBackdrop={false}
    >
      <form ref={formRef} onSubmit={submit} className="space-y-4" noValidate>
        <Field id="guard-name" label="Full name" required error={errors.name}>
          {(control) => (
            <input
              {...control}
              autoFocus
              autoComplete="off"
              aria-required="true"
              value={form.name}
              onChange={(event) => set("name", event.target.value)}
              className={controlClass}
            />
          )}
        </Field>
        {!guard && (
          <Field id="guard-email" label="Email" required error={errors.email}>
            {(control) => (
              <input
                {...control}
                type="email"
                autoComplete="off"
                aria-required="true"
                value={form.email}
                onChange={(event) => set("email", event.target.value)}
                className={controlClass}
              />
            )}
          </Field>
        )}
        <Field id="guard-phone" label="Phone number" required={!guard} error={errors.phone}>
          {(control) => (
            <input
              {...control}
              type="tel"
              autoComplete="off"
              aria-required={!guard}
              placeholder="0712 345 678"
              value={form.phone}
              onChange={(event) => set("phone", event.target.value)}
              className={controlClass}
            />
          )}
        </Field>
        {!guard && (
          <PasswordField
            value={form.password}
            error={errors.password}
            onChange={(value) => set("password", value)}
          />
        )}
        <Field
          id="guard-gate"
          label="Gate"
          hint="Visits the guard registers are recorded at this gate."
        >
          {(control) => (
            <select
              {...control}
              value={form.gateId}
              onChange={(event) => set("gateId", event.target.value)}
              className={controlClass}
            >
              <option value="">No fixed gate</option>
              {gates.map((gate) => (
                <option key={gate.id} value={gate.id}>
                  {gate.name}
                </option>
              ))}
            </select>
          )}
        </Field>
        <ActionButton
          type="submit"
          size="lg"
          className="w-full"
          busy={busy}
          busyLabel={guard ? "Saving..." : "Creating the account..."}
        >
          {guard ? "Save changes" : "Create account"}
        </ActionButton>
      </form>
    </Modal>
  );
}

export function GuardPasswordModal({
  guard,
  busy,
  onClose,
  onSave,
}: {
  guard: GuardProfile;
  busy: boolean;
  onClose: () => void;
  onSave: (password: string) => void;
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | undefined>();

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (busy) return;
    const problem = passwordProblem(password);
    setError(problem);
    if (problem) focusFirstInvalid(formRef.current);
    else onSave(password);
  };

  return (
    <Modal
      eyebrow="Security team"
      title={`New password for ${guard.full_name}`}
      onClose={onClose}
      busy={busy}
      closeOnBackdrop={false}
    >
      <form ref={formRef} onSubmit={submit} className="space-y-4" noValidate>
        <PasswordField
          value={password}
          error={error}
          autoFocus
          onChange={(value) => {
            setPassword(value);
            setError(undefined);
          }}
        />
        <ActionButton
          type="submit"
          size="lg"
          className="w-full"
          busy={busy}
          busyLabel="Setting the password..."
        >
          Set password
        </ActionButton>
      </form>
    </Modal>
  );
}
