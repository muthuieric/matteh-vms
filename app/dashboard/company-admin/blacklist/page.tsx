"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Flag, Plus, Search } from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
import { ActionButton } from "@/components/ui/action-button";
import { ConfirmDialog } from "@/components/ui/dialogs";
import { controlClass, Field, focusFirstInvalid } from "@/components/ui/field";
import { Panel, SearchField } from "@/components/ui/list-tools";
import { Modal } from "@/components/ui/modal";
import { EmptyState, LoadError, SkeletonRows } from "@/components/ui/states";
import { useAction } from "@/hooks/useAction";
import { useCompanyProfile } from "@/hooks/useCompanyProfile";
import { requestJson } from "@/lib/request-json";
import { userMessage } from "@/lib/user-message";
import { isValidPhone, normalizeKenyanPhone } from "@/lib/validation";

type RedFlag = {
  id: string;
  name: string;
  id_number: string | null;
  phone: string | null;
  reason: string | null;
};

export default function RestrictedVisitorsPage() {
  const { companyId } = useCompanyProfile();
  const { run } = useAction();
  const [redFlags, setRedFlags] = useState<RedFlag[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [retrying, setRetrying] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [adding, setAdding] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<RedFlag | null>(null);

  const load = useCallback(async () => {
    setRetrying(true);
    try {
      const { data } = await requestJson<{ data: RedFlag[] }>(
        "/api/red-flags",
        "The list could not be loaded."
      );
      setRedFlags(data);
      setLoadError(null);
    } catch (error) {
      setLoadError(userMessage(error, "The list could not be loaded."));
    } finally {
      setRetrying(false);
    }
  }, []);

  useEffect(() => {
    if (!companyId) return;
    const timer = setTimeout(() => void load(), 0);
    return () => clearTimeout(timer);
  }, [companyId, load]);

  const remove = (flag: RedFlag) =>
    run(
      "remove",
      async () => {
        await requestJson(`/api/red-flags?id=${flag.id}`, "The restriction was not removed.", {
          method: "DELETE",
        });
        setRedFlags((current) => current?.filter((item) => item.id !== flag.id) ?? null);
      },
      { success: `${flag.name} may enter again`, failure: "Restriction not removed" }
    );

  const query = searchQuery.toLowerCase().trim();
  const shown = (redFlags ?? []).filter((flag) =>
    [flag.name, flag.id_number, flag.phone, flag.reason].some((value) =>
      value?.toLowerCase().includes(query)
    )
  );

  return (
    <>
      <PageHeader
        sectionLabel="Gate security"
        title="Restricted visitors"
        description="People on this list are stopped at every gate of your building."
        actions={
          <ActionButton tone="accent" onClick={() => setAdding(true)}>
            <Plus aria-hidden="true" /> Restrict a visitor
          </ActionButton>
        }
      />

      {loadError && (
        <LoadError
          title="Restricted visitors not loaded"
          message={loadError}
          onRetry={() => void load()}
          retrying={retrying}
        />
      )}

      {(redFlags || !loadError) && (
        <Panel
          title="On the list"
          description={redFlags ? `${redFlags.length} restricted` : undefined}
          tools={
            redFlags?.length ? (
              <SearchField
                id="red-flag-search"
                label="Search restricted visitors"
                placeholder="Name, ID, phone, reason"
                value={searchQuery}
                onChange={setSearchQuery}
                className="sm:w-72"
              />
            ) : null
          }
        >
          {!redFlags ? (
            <SkeletonRows label="Loading restricted visitors" />
          ) : redFlags.length === 0 ? (
            <EmptyState
              icon={Flag}
              title="Nobody is restricted"
              description="Add someone who must not be let in."
            />
          ) : shown.length === 0 ? (
            <EmptyState
              icon={Search}
              title={`Nobody matches "${searchQuery}"`}
              action={
                <ActionButton tone="secondary" onClick={() => setSearchQuery("")}>
                  Clear search
                </ActionButton>
              }
            />
          ) : (
            <ul className="m-0 list-none divide-y divide-[#DCE2EA] p-0">
              {shown.map((flag) => (
                <li
                  key={flag.id}
                  className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6"
                >
                  <div className="min-w-0">
                    <p className="m-0 break-words font-bold text-[#0D2842]">{flag.name}</p>
                    <p className="m-0 mt-0.5 text-sm text-[#4A5B70]">
                      {[flag.id_number ? `ID ${flag.id_number}` : null, flag.phone]
                        .filter(Boolean)
                        .join(" · ") || "No ID or phone recorded"}
                    </p>
                    {flag.reason && (
                      <p className="m-0 mt-1 break-words text-sm text-[#B4500A]">
                        Reason: {flag.reason}
                      </p>
                    )}
                  </div>
                  <ActionButton
                    tone="secondary"
                    onClick={() => setPendingDelete(flag)}
                    className="shrink-0"
                    aria-label={`Lift the restriction on ${flag.name}`}
                  >
                    Lift restriction
                  </ActionButton>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      )}

      {adding && companyId && (
        <RestrictVisitorModal
          companyId={companyId}
          onClose={() => setAdding(false)}
          onAdded={() => {
            setAdding(false);
            void load();
          }}
        />
      )}

      <ConfirmDialog
        isOpen={pendingDelete !== null}
        title={`Let ${pendingDelete?.name ?? "this visitor"} in again?`}
        description="They come off the list and can enter the building like any other visitor."
        confirmLabel="Lift restriction"
        busyLabel="Lifting..."
        onConfirm={() => (pendingDelete ? remove(pendingDelete) : undefined)}
        onClose={() => setPendingDelete(null)}
      />
    </>
  );
}

function RestrictVisitorModal({
  companyId,
  onClose,
  onAdded,
}: {
  companyId: string;
  onClose: () => void;
  onAdded: () => void;
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const { busy, run } = useAction();
  const [form, setForm] = useState({ name: "", idNumber: "", phone: "", reason: "" });
  const [errors, setErrors] = useState<Partial<Record<keyof typeof form, string>>>({});

  const input = (field: keyof typeof form) => ({
    value: form[field],
    onChange: (event: React.ChangeEvent<HTMLInputElement>) => {
      const { value } = event.target;
      setForm((current) => ({ ...current, [field]: value }));
      setErrors({});
    },
    className: controlClass,
    autoComplete: "off",
  });

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const phone = form.phone.trim() ? normalizeKenyanPhone(form.phone) : "";
    const problems: typeof errors = {};
    if (!form.name.trim()) problems.name = "Enter the person's name.";
    if (!form.idNumber.trim() && !phone) {
      problems.idNumber = "Enter an ID number or a phone number, so the gate can recognise them.";
    }
    if (phone && !isValidPhone(phone)) {
      problems.phone = "Enter the full number, for example 0712 345 678.";
    }
    if (!form.reason.trim()) problems.reason = "Say why, so your team knows later.";
    setErrors(problems);
    if (Object.keys(problems).length > 0) {
      focusFirstInvalid(formRef.current);
      return;
    }
    const added = await run(
      "add",
      () =>
        requestJson("/api/red-flags", "The restriction was not saved.", {
          method: "POST",
          body: {
            company_id: companyId,
            name: form.name.trim(),
            id_number: form.idNumber.trim(),
            phone,
            reason: form.reason.trim(),
          },
        }),
      { success: `${form.name.trim()} is now restricted`, failure: "Restriction not saved" }
    );
    if (added) onAdded();
  };

  return (
    <Modal
      eyebrow="Gate security"
      title="Restrict a visitor"
      description="The gate refuses anyone whose ID or phone number matches."
      onClose={onClose}
      busy={busy !== null}
      closeOnBackdrop={false}
    >
      <form ref={formRef} onSubmit={submit} className="space-y-4" noValidate>
        <Field id="flag-name" label="Name" required error={errors.name}>
          {(control) => <input {...control} {...input("name")} autoFocus aria-required="true" />}
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="flag-id" label="ID number" error={errors.idNumber}>
            {(control) => <input {...control} {...input("idNumber")} />}
          </Field>
          <Field id="flag-phone" label="Phone number" error={errors.phone}>
            {(control) => (
              <input {...control} {...input("phone")} type="tel" placeholder="0712 345 678" />
            )}
          </Field>
        </div>
        <Field id="flag-reason" label="Reason" required error={errors.reason}>
          {(control) => <input {...control} {...input("reason")} aria-required="true" />}
        </Field>
        <ActionButton
          type="submit"
          size="lg"
          className="w-full"
          busy={busy !== null}
          busyLabel="Saving..."
        >
          Restrict this visitor
        </ActionButton>
      </form>
    </Modal>
  );
}
