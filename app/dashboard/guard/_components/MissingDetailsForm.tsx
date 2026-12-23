"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { HostPicker } from "@/components/HostPicker";
import { PhotoPicker } from "@/components/PhotoPicker";
import { ActionButton } from "@/components/ui/action-button";
import { controlClass, Field, focusFirstInvalid } from "@/components/ui/field";
import { LoadError, LoadingState, Notice } from "@/components/ui/states";
import { authedFetch } from "@/lib/client-api";
import { loadHostList, uploadVisitorPhoto, type HostList } from "@/lib/gate-client";
import { userMessage } from "@/lib/user-message";
import type { MissingDetail } from "@/lib/visitors/types";

export type MissingDetails = { visitorId: string; missing: MissingDetail[] };

/** Reads the server's answer that a visitor cannot enter before some details are added. */
export function readMissingDetails(result: {
  code?: string;
  details?: unknown;
}): MissingDetails | null {
  return result.code === "details_required" ? (result.details as MissingDetails) : null;
}

/** For a waiting visitor who has not given everything the building requires. */
export function MissingDetailsForm({
  companyId,
  visitorId,
  missing,
  submitLabel,
  onSaved,
}: MissingDetails & {
  companyId: string;
  submitLabel: string;
  onSaved: () => void | Promise<unknown>;
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const [documentType, setDocumentType] = useState("National ID");
  const [idNumber, setIdNumber] = useState("");
  const [photo, setPhoto] = useState<File | null>(null);
  const [hostId, setHostId] = useState("");
  const [errors, setErrors] = useState<Partial<Record<MissingDetail, string>>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const needsHost = missing.includes("host");
  const [list, setList] = useState<HostList | null>(null);
  const [listError, setListError] = useState<string | null>(null);
  const loadHosts = useCallback(async () => {
    if (!needsHost) return;
    setListError(null);
    try {
      setList(await loadHostList(companyId));
    } catch (error) {
      setListError(userMessage(error, "The list of hosts could not be loaded."));
    }
  }, [companyId, needsHost]);
  useEffect(() => {
    const timer = setTimeout(() => void loadHosts(), 0);
    return () => clearTimeout(timer);
  }, [loadHosts]);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (busy) return;
    const problems: typeof errors = {};
    if (missing.includes("idNumber") && !idNumber.trim()) {
      problems.idNumber = "Enter the number on the document.";
    }
    if (missing.includes("photo") && !photo) problems.photo = "This building requires a photo.";
    if (needsHost && !hostId) problems.host = "Choose a person from the list.";
    setErrors(problems);
    setFormError(null);
    if (Object.keys(problems).length > 0) {
      focusFirstInvalid(formRef.current);
      return;
    }

    setBusy(true);
    try {
      const photoKey = photo ? await uploadVisitorPhoto(companyId, photo) : null;
      const response = await authedFetch(`/api/visitors/${visitorId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ documentType, idNumber, photoKey, hostId: hostId || null }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || "The details were not saved. Try again.");
      await onSaved();
    } catch (error) {
      setFormError(userMessage(error, "The details were not saved. Try again."));
    } finally {
      setBusy(false);
    }
  };

  if (needsHost && listError) {
    return (
      <LoadError title="Hosts not loaded" message={listError} onRetry={() => void loadHosts()} />
    );
  }
  if (needsHost && !list) return <LoadingState label="Loading the list of hosts..." />;

  return (
    <form ref={formRef} onSubmit={submit} className="space-y-4" noValidate>
      <p className="m-0 text-sm text-[#26384D]">
        This building requires these details. Check them before you let the visitor in.
      </p>
      {missing.includes("idNumber") && (
        <div className="grid grid-cols-1 gap-4 min-[420px]:grid-cols-2">
          <Field id="missing-document" label="Document">
            {(control) => (
              <select
                {...control}
                value={documentType}
                onChange={(event) => setDocumentType(event.target.value)}
                className={controlClass}
              >
                <option value="National ID">National ID</option>
                <option value="Passport">Passport</option>
                <option value="Driver's License">Driver&apos;s licence</option>
              </select>
            )}
          </Field>
          <Field id="missing-id" label="Document number" required error={errors.idNumber}>
            {(control) => (
              <input
                {...control}
                aria-required="true"
                autoComplete="off"
                autoCapitalize="characters"
                inputMode={documentType === "National ID" ? "numeric" : "text"}
                value={idNumber}
                onChange={(event) => setIdNumber(event.target.value)}
                className={controlClass}
              />
            )}
          </Field>
        </div>
      )}
      {needsHost && list && (
        <Field id="missing-host" label="Who are they visiting?" required error={errors.host}>
          {(control) => (
            <HostPicker
              {...control}
              departments={list.departments}
              hosts={list.hosts}
              value={hostId}
              onChange={setHostId}
            />
          )}
        </Field>
      )}
      {missing.includes("photo") && (
        <Field id="missing-photo" label="Photo of the visitor" required error={errors.photo}>
          {(control) => <PhotoPicker control={control} facing="environment" onPick={setPhoto} />}
        </Field>
      )}
      {formError && (
        <Notice tone="error" title="Not saved">
          {formError}
        </Notice>
      )}
      <ActionButton type="submit" size="lg" busy={busy} busyLabel="Saving..." className="w-full">
        {submitLabel}
      </ActionButton>
    </form>
  );
}
