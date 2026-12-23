"use client";

import { useRef, useState } from "react";
import { useParams } from "next/navigation";
import { CalendarCheck2, CheckCircle2 } from "lucide-react";
import { PublicPage } from "@/components/PublicPage";
import { PublicPageError, PublicPageLoading } from "@/components/PublicPageState";
import { VisitCode } from "@/components/VisitCode";
import { ActionButton } from "@/components/ui/action-button";
import { controlClass, Field, focusFirstInvalid } from "@/components/ui/field";
import { Notice } from "@/components/ui/states";
import { useCompanyConfig } from "@/hooks/useCompanyConfig";
import { userMessage } from "@/lib/user-message";
import { isValidPhone, normalizeKenyanPhone } from "@/lib/validation";
import { kenyaToday, parseVisitDate } from "@/lib/visitors/dates";

type Pass = { token: string; code: string };
type Errors = { name?: string; phone?: string; visitDate?: string };

export default function PreRegisterPage() {
  const { companyId } = useParams<{ companyId: string }>();
  const { client, config, error: loadError, loading, reload } = useCompanyConfig(companyId);
  const formRef = useRef<HTMLFormElement>(null);

  const [form, setForm] = useState({ name: "", phone: "", purpose: "", visitDate: "" });
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [pass, setPass] = useState<Pass | null>(null);

  const change =
    (field: keyof typeof form) => (event: React.ChangeEvent<HTMLInputElement>) => {
      const { value } = event.target;
      setForm((current) => ({ ...current, [field]: value }));
      setErrors((current) => ({ ...current, [field]: undefined }));
    };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (busy) return;
    const problems: Errors = {};
    if (form.name.trim().length < 2) problems.name = "Enter your full name.";
    if (!isValidPhone(normalizeKenyanPhone(form.phone))) {
      problems.phone = "Enter your full mobile number, for example 0712 345 678.";
    }
    if (!parseVisitDate(form.visitDate)) {
      problems.visitDate = "Choose a date from today up to 90 days ahead.";
    }
    setErrors(problems);
    setFormError(null);
    if (Object.keys(problems).length > 0) {
      focusFirstInvalid(formRef.current);
      return;
    }

    setBusy(true);
    try {
      const result = await client.post<{ visitor: { pass: Pass } }>(
        "/api/visitors/register",
        { ...form, preRegistration: true },
        "Your visit was not booked. Try again."
      );
      setPass(result.visitor.pass);
    } catch (reason) {
      setFormError(userMessage(reason, "Your visit was not booked. Try again."));
    } finally {
      setBusy(false);
    }
  };

  if (pass) {
    return (
      <PublicPage
        icon={<CheckCircle2 aria-hidden="true" />}
        eyebrow="Your visit is booked"
        title="Save this pass"
        description="Show the QR code at the gate on the day of your visit. You will not need to wait for an SMS."
      >
        <VisitCode pass={pass} />
      </PublicPage>
    );
  }

  if (!config) {
    if (!loadError) return <PublicPageLoading />;
    return (
      <PublicPageError
        message={loadError}
        advice="Try again, or ask your host to check the link."
        onRetry={() => void reload()}
        retrying={loading}
      />
    );
  }

  return (
    <PublicPage
      icon={<CalendarCheck2 aria-hidden="true" />}
      eyebrow={config.rules.name}
      title="Book your visit"
      description="Give your details now and go straight in with a QR pass."
    >
      <form ref={formRef} onSubmit={submit} className="space-y-4" noValidate>
        <Field id="prereg-name" label="Full name" required error={errors.name}>
          {(control) => (
            <input
              {...control}
              aria-required="true"
              autoComplete="name"
              autoCapitalize="words"
              value={form.name}
              onChange={change("name")}
              className={controlClass}
            />
          )}
        </Field>
        <Field id="prereg-phone" label="Mobile number" required error={errors.phone}>
          {(control) => (
            <input
              {...control}
              type="tel"
              aria-required="true"
              autoComplete="tel"
              placeholder="0712 345 678"
              value={form.phone}
              onChange={change("phone")}
              className={controlClass}
            />
          )}
        </Field>
        <Field id="prereg-date" label="Date of visit" required error={errors.visitDate}>
          {(control) => (
            <input
              {...control}
              type="date"
              aria-required="true"
              min={kenyaToday()}
              value={form.visitDate}
              onChange={change("visitDate")}
              className={controlClass}
            />
          )}
        </Field>
        <Field id="prereg-purpose" label="Purpose of visit">
          {(control) => (
            <input
              {...control}
              placeholder="Meeting, delivery, interview"
              value={form.purpose}
              onChange={change("purpose")}
              className={controlClass}
            />
          )}
        </Field>
        {formError && (
          <Notice tone="error" title="Not booked">
            {formError}
          </Notice>
        )}
        <ActionButton type="submit" size="lg" className="w-full" busy={busy} busyLabel="Booking...">
          Book my visit
        </ActionButton>
      </form>
    </PublicPage>
  );
}
