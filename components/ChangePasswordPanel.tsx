"use client";

import { useRef, useState } from "react";
import { PasswordInput } from "@/components/PasswordInput";
import { PasswordRuleChecklist } from "@/components/PasswordRuleChecklist";
import { ActionButton } from "@/components/ui/action-button";
import { controlClass, Field, focusFirstInvalid } from "@/components/ui/field";
import { Panel } from "@/components/ui/list-tools";
import { useAction } from "@/hooks/useAction";
import { useCompanyProfile } from "@/hooks/useCompanyProfile";
import { changePassword } from "@/lib/client-auth";
import { validatePassword } from "@/lib/policy";

type PasswordErrors = { current?: string; next?: string; confirm?: string };

export function ChangePasswordPanel() {
  const { user, profile } = useCompanyProfile();
  const { busy, run } = useAction();
  const passwordForm = useRef<HTMLFormElement>(null);
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [errors, setErrors] = useState<PasswordErrors>({});

  const savePassword = async (event: React.FormEvent) => {
    event.preventDefault();
    const check = validatePassword(next);
    const problems: PasswordErrors = {};
    if (!current) problems.current = "Enter the password you use now.";
    if (!check.valid) problems.next = check.error || "Choose a stronger password.";
    if (next !== confirm) problems.confirm = "The two new passwords are different.";
    setErrors(problems);
    if (Object.keys(problems).length > 0) {
      focusFirstInvalid(passwordForm.current);
      return;
    }
    const saved = await run(
      "password",
      () => changePassword({ password: next, currentPassword: current }),
      {
        success: "Password changed",
        failure: "Password not changed",
        advice: "Your old password still works. Try again.",
      }
    );
    if (saved) {
      setCurrent("");
      setNext("");
      setConfirm("");
    }
  };

  return (
    <Panel title="Change password">
      <form
        ref={passwordForm}
        onSubmit={savePassword}
        className="space-y-4 p-4 sm:p-6"
        noValidate
      >
        {/* Lets a password manager save the new password for the right account. */}
        <input
          type="text"
          autoComplete="username"
          value={profile?.email || user?.email || ""}
          readOnly
          hidden
        />
        <Field id="current-password" label="Current password" required error={errors.current}>
          {(control) => (
            <PasswordInput
              {...control}
              aria-required="true"
              autoComplete="current-password"
              value={current}
              onChange={(event) => {
                setCurrent(event.target.value);
                setErrors({ ...errors, current: undefined });
              }}
              className={controlClass}
            />
          )}
        </Field>
        <div>
          <Field id="new-password" label="New password" required error={errors.next}>
            {(control) => (
              <PasswordInput
                {...control}
                aria-required="true"
                autoComplete="new-password"
                value={next}
                onChange={(event) => {
                  setNext(event.target.value);
                  setErrors({ ...errors, next: undefined });
                }}
                className={controlClass}
              />
            )}
          </Field>
          <PasswordRuleChecklist password={next} />
        </div>
        <Field
          id="confirm-password"
          label="New password again"
          required
          error={
            errors.confirm ??
            (confirm && !next.startsWith(confirm)
              ? "The two new passwords are different."
              : undefined)
          }
        >
          {(control) => (
            <PasswordInput
              {...control}
              aria-required="true"
              autoComplete="new-password"
              value={confirm}
              onChange={(event) => {
                setConfirm(event.target.value);
                setErrors({ ...errors, confirm: undefined });
              }}
              className={controlClass}
            />
          )}
        </Field>
        <ActionButton
          type="submit"
          size="lg"
          className="w-full"
          disabled={busy !== null}
          busy={busy === "password"}
          busyLabel="Changing..."
        >
          Change password
        </ActionButton>
      </form>
    </Panel>
  );
}
