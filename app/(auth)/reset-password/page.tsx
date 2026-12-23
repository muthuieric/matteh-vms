"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { PasswordInput } from "@/components/PasswordInput";
import { PasswordRuleChecklist } from "@/components/PasswordRuleChecklist";
import { PublicHeader } from "@/components/PublicHeader";
import { ActionButton, actionButtonClass } from "@/components/ui/action-button";
import { controlClass, Field, focusFirstInvalid } from "@/components/ui/field";
import { LoadingState, Notice } from "@/components/ui/states";
import { useToast } from "@/components/ui/toast";
import { changePassword, signOut } from "@/lib/client-auth";
import { isStrongPassword, MIN_PASSWORD_LENGTH } from "@/lib/policy";
import { supabase } from "@/lib/supabase";
import { userMessage } from "@/lib/user-message";

export default function ResetPasswordPage() {
  const router = useRouter();
  const { toast } = useToast();
  const formRef = useRef<HTMLFormElement>(null);
  /** The emailed link signs the person in; without that no password can be changed. */
  const [access, setAccess] = useState<"checking" | "ready" | "none">("checking");
  const [loading, setLoading] = useState(false);
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [fieldErrors, setFieldErrors] = useState<{ password?: string; confirm?: string }>({});
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (active) setAccess(data.session ? "ready" : "none");
      })
      .catch(() => {
        if (active) setAccess("none");
      });
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      if (active && session) setAccess("ready");
    });
    return () => {
      active = false;
      data.subscription.unsubscribe();
    };
  }, []);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (loading) return;
    setError(null);

    const problems = {
      password: isStrongPassword(password)
        ? undefined
        : "This password does not meet every rule below.",
      confirm: confirmPassword === password ? undefined : "The two passwords are not the same.",
    };
    setFieldErrors(problems);
    if (problems.password || problems.confirm) {
      focusFirstInvalid(formRef.current);
      return;
    }

    setLoading(true);
    try {
      await changePassword({ password });
      await signOut();
      toast({
        type: "success",
        title: "Password changed",
        description: "Sign in with your new password.",
      });
      router.push("/login");
    } catch (err) {
      setError(userMessage(err, "Your password was not changed. Try again in a moment."));
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-dvh flex-col bg-[#F5F7FA] text-[#26384D]">
      <PublicHeader />
      <main className="flex flex-1 items-start justify-center p-4 sm:items-center sm:p-6">
        <div className="w-full max-w-md rounded-[12px] border border-t-4 border-[#DCE2EA] border-t-[#0A6A90] bg-white p-5 sm:p-7">
          <h1 className="m-0 text-2xl font-bold text-[#0D2842]">Choose a new password</h1>

          {access === "checking" ? (
            <LoadingState label="Checking your link..." />
          ) : access === "none" ? (
            <div className="mt-4 flex flex-col gap-4">
              <Notice tone="error" title="This link no longer works">
                Password links can be used once and expire after a while. Ask for a new one.
              </Notice>
              <Link href="/forgot-password" className={actionButtonClass("primary")}>
                Send a new link
              </Link>
              <Link href="/login" className={actionButtonClass("secondary")}>
                Back to sign in
              </Link>
            </div>
          ) : (
            <form ref={formRef} onSubmit={handleSubmit} className="mt-5 space-y-4" noValidate>
              {error && <Notice tone="error">{error}</Notice>}
              <div>
                <Field id="new-password" label="New password" required error={fieldErrors.password}>
                  {(control) => (
                    <PasswordInput
                      {...control}
                      name="password"
                      required
                      autoFocus
                      minLength={MIN_PASSWORD_LENGTH}
                      autoComplete="new-password"
                      value={password}
                      onChange={(event) => {
                        setPassword(event.target.value);
                        setFieldErrors({});
                      }}
                      disabled={loading}
                      className={controlClass}
                    />
                  )}
                </Field>
                <PasswordRuleChecklist password={password} />
              </div>
              <Field
                id="confirm-password"
                label="Type it again"
                required
                error={fieldErrors.confirm}
              >
                {(control) => (
                  <PasswordInput
                    {...control}
                    name="confirmPassword"
                    required
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(event) => {
                      setConfirmPassword(event.target.value);
                      setFieldErrors((current) => ({ ...current, confirm: undefined }));
                    }}
                    disabled={loading}
                    className={controlClass}
                  />
                )}
              </Field>
              <ActionButton
                type="submit"
                size="lg"
                busy={loading}
                busyLabel="Saving..."
                className="w-full"
              >
                Save password
              </ActionButton>
            </form>
          )}
        </div>
      </main>
    </div>
  );
}
