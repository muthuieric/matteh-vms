"use client";

import { useId, useRef, useState } from "react";
import Link from "next/link";
import { Loader2, ScanLine } from "lucide-react";
import PhoneInput from "react-phone-input-2";
import "react-phone-input-2/lib/style.css";
import { HostPicker, type DepartmentOption, type HostOption } from "@/components/HostPicker";
import { PhotoPicker } from "@/components/PhotoPicker";
import { ActionButton } from "@/components/ui/action-button";
import { controlClass, Field, focusFirstInvalid } from "@/components/ui/field";
import { Notice } from "@/components/ui/states";
import type { ScannedId } from "@/lib/visitors/id-card-text";
import { ID_SCAN_PROCESSOR } from "@/lib/visitors/ocr/provider";
import { userMessage } from "@/lib/user-message";
import { isValidPhone, normalizeKenyanPhone } from "@/lib/validation";
import { cn } from "@/lib/utils";

export interface VisitorFormRules {
  requirePhoto: boolean;
  askPhone: boolean;
  askId: boolean;
  askHost: boolean;
  askPurpose: boolean;
  askVehicle: boolean;
  customFields: { id: string; label: string }[];
}

/** What the registration route expects, apart from the company and the stored photo. */
export interface VisitorDetails {
  name: string;
  phone: string;
  documentType: string;
  idNumber: string;
  hostId: string | null;
  purpose: string;
  vehicleReg: string;
  customData: Record<string, string>;
}

type FieldName = "name" | "phone" | "idNumber" | "hostId" | "photo" | "consent";

interface VisitorFormProps {
  rules: VisitorFormRules;
  departments: DepartmentOption[];
  hosts: HostOption[];
  /** Who holds the device: it changes the wording and the keyboard focus. */
  filledBy: "visitor" | "guard";
  /** Reads an ID card. Rejects with a message for the user. */
  onReadId: (file: File) => Promise<ScannedId>;
  /** Rejects with a message for the user; what was typed is then kept. */
  onSubmit: (details: VisitorDetails, photo: File | null) => Promise<void>;
  submitLabel: string;
}

const TERMS = {
  visitor:
    `By registering, you agree to comply with all building security policies and procedures. You consent to the collection, processing, and temporary storage of your personal data (including identification details and facial capture, if applicable) strictly for building security and safety audit purposes. If you use an ID card photo to fill in this form, it is sent to ${ID_SCAN_PROCESSOR} to read the name and ID number, and is not stored. Management reserves the right to deny entry, conduct searches, or escort individuals off the premises for non-compliance. Your data will be handled in accordance with local data protection laws.`,
  guard:
    `By registering, the visitor agrees to comply with all building security policies and procedures. The visitor consents to the collection, processing, and temporary storage of their personal data (including identification details and facial capture, if applicable) strictly for building security and safety audit purposes. If an ID card photo is used to fill in this form, it is sent to ${ID_SCAN_PROCESSOR} to read the name and ID number, and is not stored. Management reserves the right to deny entry, conduct searches, or escort individuals off the premises for non-compliance. Data is handled in accordance with local data protection laws.`,
};

/** The check-in form, used by a visitor on their own phone and by a guard at the gate. */
export function VisitorForm({
  rules,
  departments,
  hosts,
  filledBy,
  onReadId,
  onSubmit,
  submitLabel,
}: VisitorFormProps) {
  const uid = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const idCardRef = useRef<HTMLInputElement>(null);
  const readResultRef = useRef<HTMLParagraphElement>(null);

  const [details, setDetails] = useState<VisitorDetails>({
    name: "",
    phone: "",
    documentType: "National ID",
    idNumber: "",
    hostId: null,
    purpose: "",
    vehicleReg: "",
    customData: {},
  });
  const [photo, setPhoto] = useState<File | null>(null);
  const [agreed, setAgreed] = useState(false);
  const [errors, setErrors] = useState<Partial<Record<FieldName, string>>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [reading, setReading] = useState(false);
  const [readResult, setReadResult] = useState<{ ok: boolean; text: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const update = (changes: Partial<VisitorDetails>, clears?: FieldName) => {
    setDetails((current) => ({ ...current, ...changes }));
    if (clears) setErrors((current) => ({ ...current, [clears]: undefined }));
  };

  // The photo leaves the device as soon as it is chosen, so consent comes first.
  const askConsent = () => {
    setErrors((current) => ({
      ...current,
      consent:
        filledBy === "visitor"
          ? "Agree to the terms before you use an ID card photo."
          : "Ask the visitor to agree to the terms and tick the box before you photograph the card.",
    }));
    formRef.current?.querySelector<HTMLElement>(`#${CSS.escape(`${uid}-consent`)}`)?.focus();
  };

  const chooseIdPhoto = () => {
    if (agreed) idCardRef.current?.click();
    else askConsent();
  };

  const readIdCard = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (!agreed) return askConsent();
    setReading(true);
    setReadResult(null);
    try {
      const found = await onReadId(file);
      // A building that does not ask for the ID number does not get it from the card either.
      const idNumber = rules.askId ? found.id_number : "";
      if (found.full_name) update({ name: found.full_name }, "name");
      if (idNumber) update({ idNumber, documentType: "National ID" }, "idNumber");
      setReadResult(
        !found.full_name
          ? { ok: false, text: "The name could not be read. Type it, and check the rest against the card." }
          : rules.askId && !idNumber
            ? { ok: false, text: "The ID number could not be read. Type it, and check the name against the card." }
            : { ok: true, text: "Filled in from the card. Check every letter and digit before you go on." }
      );
    } catch (error) {
      setReadResult({
        ok: false,
        text: userMessage(error, "The card could not be read. Type the details below."),
      });
    } finally {
      setReading(false);
      // Back from the camera, a phone may show another part of the form.
      requestAnimationFrame(() => readResultRef.current?.scrollIntoView({ block: "center" }));
    }
  };

  const phone = details.phone ? `+${details.phone.replace(/^\+/, "")}` : "";
  const their = filledBy === "visitor" ? "your" : "the visitor's";

  const findProblems = (): Partial<Record<FieldName, string>> => {
    const problems: Partial<Record<FieldName, string>> = {};
    if (!details.name.trim()) problems.name = `Enter ${their} full name.`;
    if (rules.askPhone && !isValidPhone(normalizeKenyanPhone(phone))) {
      problems.phone = `Enter ${their} full mobile number, for example 0712 345 678.`;
    }
    if (rules.askId && !details.idNumber.trim()) {
      problems.idNumber = "Enter the number on the document.";
    }
    if (rules.askHost && !details.hostId) {
      problems.hostId = "Choose a person from the list.";
    }
    if (rules.requirePhoto && !photo) problems.photo = "This building requires a photo.";
    if (!agreed) {
      problems.consent =
        filledBy === "visitor"
          ? "Agree to the terms to register."
          : "Ask the visitor to agree to the terms, then tick the box.";
    }
    return problems;
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (submitting) return;
    setFormError(null);
    const problems = findProblems();
    setErrors(problems);
    if (Object.keys(problems).length > 0) {
      focusFirstInvalid(formRef.current);
      return;
    }
    setSubmitting(true);
    try {
      await onSubmit({ ...details, phone }, photo);
    } catch (error) {
      setFormError(userMessage(error, "The visit was not registered. Try again."));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form ref={formRef} onSubmit={submit} className="space-y-4" noValidate>
      <div className="space-y-2">
        <details className="rounded-lg border border-[#DCE2EA] bg-[#F8FAFC] text-sm">
          <summary className="flex min-h-11 cursor-pointer items-center px-3.5 font-semibold text-[#0A6A90]">
            Read the terms of entry and how data is used
          </summary>
          <p className="m-0 border-t border-[#DCE2EA] p-3.5 leading-relaxed text-[#26384D]">
            {TERMS[filledBy]}
          </p>
        </details>
        <label
          htmlFor={`${uid}-consent`}
          className="flex min-h-11 cursor-pointer items-center gap-3 text-sm font-medium leading-snug text-[#26384D]"
        >
          <input
            id={`${uid}-consent`}
            type="checkbox"
            checked={agreed}
            aria-required="true"
            aria-invalid={errors.consent ? true : undefined}
            aria-describedby={errors.consent ? `${uid}-consent-note` : undefined}
            onChange={(event) => {
              setAgreed(event.target.checked);
              setErrors((current) => ({ ...current, consent: undefined }));
            }}
            className="h-6 w-6 shrink-0 cursor-pointer accent-[#0A6A90]"
          />
          <span>
            {filledBy === "visitor"
              ? "I agree to the terms of entry and to the use of my data."
              : "The visitor agrees to the terms of entry and to the use of their data."}
            <span className="text-[#B4500A]" aria-hidden="true">
              {" "}
              *
            </span>
          </span>
        </label>
        {/* Not inside the label, where a tap would also tick the box. A new tab keeps what was typed. */}
        <Link
          href="/privacy"
          target="_blank"
          rel="noopener"
          className="ml-9 inline-flex min-h-11 items-center text-sm font-semibold text-[#0A6A90] underline underline-offset-2 hover:text-[#0A7BA7]"
        >
          Privacy Policy
          <span className="sr-only"> (opens in a new tab)</span>
        </Link>
        {errors.consent && (
          <p
            id={`${uid}-consent-note`}
            role="alert"
            className="m-0 text-sm font-medium text-[#B4500A]"
          >
            {errors.consent}
          </p>
        )}
      </div>

      <div>
        <input
          ref={idCardRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={readIdCard}
        />
        <button
          type="button"
          onClick={chooseIdPhoto}
          disabled={reading || submitting}
          className="flex min-h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-lg border-2 border-dashed border-[#0A6A90]/50 bg-[#E6F4F9] px-4 text-sm font-semibold text-[#0D2842] hover:bg-[#D7EEF7] disabled:cursor-wait disabled:opacity-70"
        >
          {reading ? (
            <Loader2 className="h-5 w-5 animate-spin text-[#0A6A90]" aria-hidden="true" />
          ) : (
            <ScanLine className="h-5 w-5 text-[#0A6A90]" aria-hidden="true" />
          )}
          {reading ? "Reading the card..." : "Fill in from an ID card photo"}
        </button>
        {/* <p className="m-0 mt-2 text-xs text-[#4A5B70]">
          Kenyan national ID, front side. {ID_SCAN_PROCESSOR} reads the photo; we do not keep it.
        </p> */}
        <p
          ref={readResultRef}
          role="status"
          className={cn(
            "m-0 text-sm font-medium",
            readResult && "mt-2",
            readResult?.ok ? "text-[#0A6A90]" : "text-[#B4500A]"
          )}
        >
          {readResult?.text}
        </p>
      </div>

      <Field id={`${uid}-name`} label="Full name" required error={errors.name}>
        {(control) => (
          <input
            {...control}
            autoFocus={filledBy === "guard"}
            autoComplete={filledBy === "visitor" ? "name" : "off"}
            autoCapitalize="words"
            aria-required="true"
            value={details.name}
            onChange={(event) => update({ name: event.target.value }, "name")}
            className={controlClass}
          />
        )}
      </Field>

      {rules.askPhone && (
        <Field
          id={`${uid}-phone`}
          label="Mobile number"
          required
          error={errors.phone}
          hint="The visit code is sent here by SMS."
        >
          {(control) => (
            <PhoneInput
              country="ke"
              value={details.phone}
              onChange={(value) => update({ phone: value }, "phone")}
              inputProps={{
                ...control,
                inputMode: "tel",
                autoComplete: filledBy === "visitor" ? "tel" : "off",
                "aria-required": true,
              }}
              inputClass={cn(
                "!h-12 !w-full !rounded-lg !border !bg-[#F8FAFC] !text-[#0D2842]",
                errors.phone ? "!border-[#B4500A] !bg-[#FFF4EB]" : "!border-[#C3CCD8]"
              )}
              containerClass="w-full"
              buttonClass="!rounded-l-lg !border-[#C3CCD8] !bg-[#F1F4F8]"
            />
          )}
        </Field>
      )}

      {rules.askId && (
        <div className="grid grid-cols-1 gap-4 min-[420px]:grid-cols-2">
          <Field id={`${uid}-document`} label="Document">
            {(control) => (
              <select
                {...control}
                value={details.documentType}
                onChange={(event) => update({ documentType: event.target.value })}
                className={controlClass}
              >
                <option value="National ID">National ID</option>
                <option value="Passport">Passport</option>
                <option value="Driver's License">Driver&apos;s licence</option>
              </select>
            )}
          </Field>
          <Field id={`${uid}-id`} label="Document number" required error={errors.idNumber}>
            {(control) => (
              <input
                {...control}
                aria-required="true"
                autoComplete="off"
                autoCapitalize="characters"
                inputMode={details.documentType === "National ID" ? "numeric" : "text"}
                value={details.idNumber}
                onChange={(event) => update({ idNumber: event.target.value }, "idNumber")}
                className={controlClass}
              />
            )}
          </Field>
        </div>
      )}

      {rules.askHost && (
        <Field
          id={`${uid}-host`}
          label={filledBy === "visitor" ? "Who are you visiting?" : "Who are they visiting?"}
          required
          error={errors.hostId}
        >
          {(control) => (
            <HostPicker
              {...control}
              departments={departments}
              hosts={hosts}
              value={details.hostId ?? ""}
              onChange={(hostId) => update({ hostId: hostId || null }, "hostId")}
            />
          )}
        </Field>
      )}

      {rules.askPurpose && (
        <Field id={`${uid}-purpose`} label="Purpose of visit">
          {(control) => (
            <input
              {...control}
              value={details.purpose}
              onChange={(event) => update({ purpose: event.target.value })}
              placeholder="Meeting, delivery, interview"
              className={controlClass}
            />
          )}
        </Field>
      )}

      {rules.askVehicle && (
        <Field id={`${uid}-vehicle`} label="Vehicle registration" hint="Leave empty if on foot.">
          {(control) => (
            <input
              {...control}
              autoComplete="off"
              autoCapitalize="characters"
              value={details.vehicleReg}
              onChange={(event) => update({ vehicleReg: event.target.value })}
              placeholder="KCA 123A"
              className={cn(controlClass, "uppercase placeholder:normal-case")}
            />
          )}
        </Field>
      )}

      {rules.customFields.length > 0 && (
        <p className="m-0 text-sm text-[#4A5B70]">
          Do not write ID, phone, health or bank details in the answers below.
        </p>
      )}
      {rules.customFields.map((field) => (
        <Field key={field.id} id={`${uid}-custom-${field.id}`} label={field.label}>
          {(control) => (
            <input
              {...control}
              value={details.customData[field.id] ?? ""}
              onChange={(event) =>
                update({ customData: { ...details.customData, [field.id]: event.target.value } })
              }
              className={controlClass}
            />
          )}
        </Field>
      ))}

      {rules.requirePhoto && (
        <Field id={`${uid}-photo`} label="Photo of the visitor" required error={errors.photo}>
          {(control) => (
            <PhotoPicker
              control={control}
              facing={filledBy === "visitor" ? "user" : "environment"}
              onPick={(file) => {
                setPhoto(file);
                setErrors((current) => ({ ...current, photo: undefined }));
              }}
            />
          )}
        </Field>
      )}

      {formError && (
        <Notice tone="error" title="Not registered">
          {formError}
        </Notice>
      )}

      <ActionButton
        type="submit"
        size="lg"
        busy={submitting}
        busyLabel="Registering..."
        disabled={reading}
        className="w-full"
      >
        {submitLabel}
      </ActionButton>
    </form>
  );
}
