"use client";

import { useState } from "react";
import { Briefcase, Camera, Car, ListPlus, Loader2, Trash2, Users } from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
import { ActionButton } from "@/components/ui/action-button";
import { ConfirmDialog } from "@/components/ui/dialogs";
import { controlClass, Field } from "@/components/ui/field";
import { Panel } from "@/components/ui/list-tools";
import { EmptyState, Notice } from "@/components/ui/states";
import { Switch } from "@/components/ui/switch";
import { useAction } from "@/hooks/useAction";
import { useCompanyProfile } from "@/hooks/useCompanyProfile";
import { requestJson } from "@/lib/request-json";
import { isSensitiveLabel, SENSITIVE_LABEL_MESSAGE } from "@/lib/visitors/sensitive-labels";

type CustomField = { id: string; label: string; active: boolean };
type ToggleRule = "require_photo" | "ask_host" | "ask_purpose" | "ask_vehicle";
type Rules = Record<ToggleRule, boolean> & { custom_fields: CustomField[] };

const QUESTIONS = [
  {
    field: "ask_host",
    label: "Host",
    description: "Visitors choose who they are visiting.",
    Icon: Users,
  },
  {
    field: "ask_purpose",
    label: "Purpose of visit",
    description: "Visitors say why they have come.",
    Icon: Briefcase,
  },
  {
    field: "ask_vehicle",
    label: "Vehicle",
    description: "Visitors give their registration number.",
    Icon: Car,
  },
  {
    field: "require_photo",
    label: "Photo",
    description: "Nobody can register without a photo.",
    Icon: Camera,
  },
] as const;

export default function BuildingRulesPage() {
  const { company, refresh } = useCompanyProfile();
  const { busy, run } = useAction();

  // What this page has just changed, shown before the profile is reloaded.
  const [edits, setEdits] = useState<Partial<Rules>>({});
  const rule = (name: ToggleRule) => edits[name] ?? company?.[name] ?? false;
  const customFields = edits.custom_fields ?? company?.custom_fields ?? [];
  const [newLabel, setNewLabel] = useState("");
  const [labelError, setLabelError] = useState<string | null>(null);
  const [removing, setRemoving] = useState<CustomField | null>(null);
  const saving = busy !== null;

  const save = async (changes: Partial<Rules>, success: string) => {
    if (saving) return false;
    setEdits(changes);
    const saved = await run(
      "save",
      async () => {
        await requestJson("/api/companies/rules", "The rules were not saved.", {
          method: "PATCH",
          body: changes,
        });
        await refresh();
      },
      { success, failure: "Not saved", advice: "The earlier setting still applies. Try again." }
    );
    setEdits({});
    return saved;
  };

  const addField = async (event: React.FormEvent) => {
    event.preventDefault();
    const label = newLabel.trim();
    if (!label) {
      setLabelError("Enter the question to ask.");
      return;
    }
    if (customFields.some((field) => field.label.toLowerCase() === label.toLowerCase())) {
      setLabelError("You already ask this.");
      return;
    }
    if (isSensitiveLabel(label)) {
      setLabelError(SENSITIVE_LABEL_MESSAGE);
      return;
    }
    const field = { id: Date.now().toString(), label, active: true };
    if (await save({ custom_fields: [...customFields, field] }, `"${label}" added`)) {
      setNewLabel("");
    }
  };

  return (
    <>
      <PageHeader
        sectionLabel="Building rules"
        title="What visitors are asked"
        description="Each change is saved at once and applies to the next visitor."
        actions={
          <p
            role="status"
            className="m-0 flex min-h-10 items-center gap-2 text-sm font-semibold text-white"
          >
            {saving && (
              <>
                <Loader2 className="h-4 w-4 animate-spin text-[#F68220]" aria-hidden="true" />
                Saving...
              </>
            )}
          </p>
        }
      />

      <div className="grid items-start gap-4 sm:gap-6 lg:grid-cols-2">
        <Panel title="Standard questions" description="Switch on what your building needs.">
          <ul className="m-0 list-none divide-y divide-[#DCE2EA] p-0">
            {QUESTIONS.map(({ field, label, description, Icon }) => (
              <li key={field} className="flex items-center gap-3 px-4 py-3 sm:px-6">
                <Icon className="h-5 w-5 shrink-0 text-[#0A6A90]" aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <p id={`${field}-label`} className="m-0 text-sm font-bold text-[#0D2842]">
                    {label}
                  </p>
                  <p id={`${field}-note`} className="m-0 text-sm text-[#4A5B70]">
                    {description}
                  </p>
                </div>
                <Switch
                  checked={rule(field)}
                  disabled={saving || !company}
                  aria-labelledby={`${field}-label`}
                  aria-describedby={`${field}-note`}
                  onChange={(on) =>
                    void save({ [field]: on }, `${label}: ${on ? "asked" : "no longer asked"}`)
                  }
                />
              </li>
            ))}
          </ul>
        </Panel>

        <Panel title="Your own questions" description="For example a laptop serial number.">
          <div className="px-4 pt-4 sm:px-6">
            <Notice tone="info" title="Do not ask for sensitive data here">
              No ID, passport, phone, KRA PIN, health or bank details. Use the standard questions
              for ID and phone numbers.
            </Notice>
          </div>
          <form
            onSubmit={addField}
            noValidate
            className="flex items-start gap-2.5 border-b border-[#DCE2EA] p-4 sm:px-6"
          >
            <Field id="new-question" label="New question" error={labelError} className="flex-1">
              {(control) => (
                <input
                  {...control}
                  autoComplete="off"
                  placeholder="Laptop serial number"
                  value={newLabel}
                  onChange={(event) => {
                    setNewLabel(event.target.value);
                    setLabelError(null);
                  }}
                  className={controlClass}
                />
              )}
            </Field>
            <ActionButton
              type="submit"
              size="lg"
              className="mt-[26px]"
              disabled={saving || !company}
            >
              Add
            </ActionButton>
          </form>
          {customFields.length === 0 ? (
            <EmptyState icon={ListPlus} title="No questions of your own yet" />
          ) : (
            <ul className="m-0 list-none divide-y divide-[#DCE2EA] p-0">
              {customFields.map((field) => (
                <li key={field.id} className="flex items-center gap-3 px-4 py-3 sm:px-6">
                  <p
                    id={`custom-${field.id}`}
                    className="m-0 min-w-0 flex-1 break-words text-sm font-bold text-[#0D2842]"
                  >
                    {field.label}
                    {isSensitiveLabel(field.label) && (
                      <span className="mt-0.5 block font-medium text-[#B4500A]">
                        Asks for sensitive data. Switch it off or delete it.
                      </span>
                    )}
                  </p>
                  <Switch
                    checked={field.active}
                    disabled={saving}
                    aria-labelledby={`custom-${field.id}`}
                    onChange={(active) =>
                      void save(
                        {
                          custom_fields: customFields.map((item) =>
                            item.id === field.id ? { ...item, active } : item
                          ),
                        },
                        `${field.label}: ${active ? "asked" : "no longer asked"}`
                      )
                    }
                  />
                  <ActionButton
                    tone="dangerOutline"
                    disabled={saving}
                    onClick={() => setRemoving(field)}
                    aria-label={`Delete the question ${field.label}`}
                    title="Delete"
                    className="w-11 px-0"
                  >
                    <Trash2 aria-hidden="true" />
                  </ActionButton>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>

      <ConfirmDialog
        isOpen={removing !== null}
        title={`Delete "${removing?.label ?? ""}"?`}
        description="Visitors are no longer asked. To stop asking for a while, switch it off instead."
        confirmLabel="Delete question"
        busyLabel="Deleting..."
        destructive
        onConfirm={() =>
          removing
            ? save(
                { custom_fields: customFields.filter((field) => field.id !== removing.id) },
                `"${removing.label}" deleted`
              )
            : undefined
        }
        onClose={() => setRemoving(null)}
      />
    </>
  );
}
