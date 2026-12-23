"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, MailCheck } from "lucide-react";
import { AuthBrandAside } from "@/components/AuthBrandAside";
import { AuthSplitLayout } from "@/components/AuthSplitLayout";
import { useCaptcha } from "@/components/Captcha";
import { ActionButton, actionButtonClass } from "@/components/ui/action-button";
import { controlClass, Field, focusFirstInvalid } from "@/components/ui/field";
import { Notice } from "@/components/ui/states";
import { supabase } from "@/lib/supabase";
import { userMessage } from "@/lib/user-message";

export default function ForgotPasswordPage() {
  const formRef = useRef<HTMLFormElement>(null);
  const [loading, setLoading] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [emailError, setEmailError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const captcha = useCaptcha();

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (loading) return;
    setError(null);

    const address = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) {
      setEmailError(
        address ? "This does not look like an email address." : "Enter your email address."
      );
      focusFirstInvalid(formRef.current);
      return;
    }

    if (captcha.problem) {
      setError(captcha.problem);
      return;
    }

    setLoading(true);
    try {
      const { error: sendError } = await supabase.auth.resetPasswordForEmail(address, {
        redirectTo: `${window.location.origin}/reset-password`,
        captchaToken: captcha.token,
      });
      if (sendError) throw sendError;
      setSentTo(address);
    } catch (err) {
      setError(userMessage(err, "The link could not be sent. Try again in a moment."));
    } finally {
      setLoading(false);
      captcha.reset();
    }
  };

  return (
    <AuthSplitLayout aside={<AuthBrandAside compact />}>
      <div>
        <h1 className="m-0 text-2xl font-bold leading-tight text-[#0D2842]">
          {sentTo ? "Check your email" : "Reset your password"}
        </h1>
        {!sentTo && (
          <p className="m-0 mt-1 text-sm text-[#4A5B70]">
            Enter the email you sign in with. We will send a link to choose a new password.
          </p>
        )}
      </div>

      <div className="rounded-[12px] border border-t-4 border-[#DCE2EA] border-t-[#0A6A90] bg-white p-5 sm:p-7">
        {sentTo ? (
          <div className="flex flex-col gap-4" role="status">
            <MailCheck className="h-10 w-10 text-[#0A6A90]" aria-hidden="true" />
            <p className="m-0 text-sm leading-relaxed">
              If an account uses <strong className="break-all text-[#0D2842]">{sentTo}</strong>, a
              link is on its way. Open it on this device. It can take a few minutes, so check your
              spam folder too.
            </p>
            <Link href="/login" className={actionButtonClass("primary")}>
              <ArrowLeft aria-hidden="true" /> Back to sign in
            </Link>
            <ActionButton tone="secondary" onClick={() => setSentTo(null)}>
              Use another email or send again
            </ActionButton>
          </div>
        ) : (
          <form ref={formRef} onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
            {error && <Notice tone="error">{error}</Notice>}
            <Field id="recovery-email" label="Email address" required error={emailError}>
              {(control) => (
                <input
                  {...control}
                  name="email"
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  autoCapitalize="none"
                  spellCheck={false}
                  autoFocus
                  required
                  value={email}
                  onChange={(event) => {
                    setEmail(event.target.value);
                    setEmailError(null);
                  }}
                  placeholder="name@company.co.ke"
                  className={controlClass}
                />
              )}
            </Field>
            {captcha.field}
            <ActionButton type="submit" size="lg" busy={loading} busyLabel="Sending link...">
              Send the link
            </ActionButton>
            <Link
              href="/login"
              className="inline-flex min-h-11 items-center gap-1.5 self-start text-sm font-semibold text-[#0A6A90] underline underline-offset-4"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Back to sign in
            </Link>
          </form>
        )}
      </div>
    </AuthSplitLayout>
  );
}
