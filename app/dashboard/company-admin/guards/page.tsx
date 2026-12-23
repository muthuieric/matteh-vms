"use client";

import { useState } from "react";
import { DoorOpen, KeyRound, Pencil, Plus, Trash2, UserPlus } from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
import { ActionButton } from "@/components/ui/action-button";
import { ConfirmDialog, PromptDialog } from "@/components/ui/dialogs";
import { controlClass, Field } from "@/components/ui/field";
import { Panel, StatusBadge } from "@/components/ui/list-tools";
import { EmptyState, LoadError, SkeletonRows } from "@/components/ui/states";
import { GuardModal, GuardPasswordModal } from "./_components/GuardForms";
import { useGuards, type Gate, type GuardProfile } from "./_hooks/useGuards";

export default function GuardsAndGatesPage() {
  const {
    data,
    loadError,
    retrying,
    reload,
    busy,
    createGate,
    renameGate,
    deleteGate,
    createGuard,
    updateGuard,
    changeGuardPassword,
    deleteGuard,
  } = useGuards();

  const [newGate, setNewGate] = useState("");
  const [newGateError, setNewGateError] = useState<string | null>(null);
  const [renaming, setRenaming] = useState<Gate | null>(null);
  const [deletingGate, setDeletingGate] = useState<Gate | null>(null);

  const [guardForm, setGuardForm] = useState<{ guard: GuardProfile | null } | null>(null);
  const [passwordGuard, setPasswordGuard] = useState<GuardProfile | null>(null);
  const [deletingGuard, setDeletingGuard] = useState<GuardProfile | null>(null);

  const addGate = async (event: React.FormEvent) => {
    event.preventDefault();
    const name = newGate.trim();
    if (!name) {
      setNewGateError("Enter a name for the gate.");
      return;
    }
    if (await createGate(name)) setNewGate("");
  };

  const guardsAt = (gateId: string) =>
    data?.guards.filter((guard) => guard.gate_id === gateId).length ?? 0;

  return (
    <>
      <PageHeader
        sectionLabel="Security team"
        title="Guards and gates"
        description="Create sign-ins for your guards and name the gates they work at."
        actions={
          <ActionButton
            tone="accent"
            disabled={!data}
            onClick={() => setGuardForm({ guard: null })}
          >
            <Plus aria-hidden="true" /> Add a guard
          </ActionButton>
        }
      />

      {loadError && (
        <LoadError
          title="Guards and gates not loaded"
          message={loadError}
          onRetry={() => void reload()}
          retrying={retrying}
        />
      )}

      {!data && !loadError && <SkeletonRows label="Loading guards and gates" />}

      {data && (
        <div className="grid items-start gap-4 sm:gap-6 lg:grid-cols-3">
          <Panel title="Guards" className="lg:order-2 lg:col-span-2">
            {data.guards.length === 0 ? (
              <EmptyState
                icon={UserPlus}
                title="No guards yet"
                description="Add your first guard so that someone can check visitors in."
                action={
                  <ActionButton onClick={() => setGuardForm({ guard: null })}>
                    Add a guard
                  </ActionButton>
                }
              />
            ) : (
              <ul className="m-0 list-none divide-y divide-[#DCE2EA] p-0">
                {data.guards.map((guard) => {
                  const gate = data.gates.find((item) => item.id === guard.gate_id);
                  return (
                    <li
                      key={guard.id}
                      className="flex flex-col gap-3 px-4 py-4 sm:px-6 md:flex-row md:items-center md:justify-between"
                    >
                      <div className="min-w-0">
                        <p className="m-0 flex flex-wrap items-center gap-x-2.5 gap-y-1">
                          <span className="min-w-0 break-words font-bold text-[#0D2842]">
                            {guard.full_name}
                          </span>
                          <StatusBadge tone={gate ? "good" : "neutral"}>
                            {gate?.name ?? "No fixed gate"}
                          </StatusBadge>
                        </p>
                        <p className="m-0 mt-1 break-words text-sm text-[#4A5B70]">
                          {[guard.email, guard.phone].filter(Boolean).join(" · ") ||
                            "No contact details"}
                        </p>
                      </div>
                      <div className="flex shrink-0 gap-2">
                        <ActionButton
                          tone="secondary"
                          onClick={() => setGuardForm({ guard })}
                          aria-label={`Edit ${guard.full_name}`}
                          className="flex-1 px-3.5"
                        >
                          <Pencil aria-hidden="true" /> Edit
                        </ActionButton>
                        <ActionButton
                          tone="secondary"
                          onClick={() => setPasswordGuard(guard)}
                          aria-label={`Set a new password for ${guard.full_name}`}
                          className="flex-1 px-3.5"
                        >
                          <KeyRound aria-hidden="true" /> Password
                        </ActionButton>
                        <ActionButton
                          tone="dangerOutline"
                          onClick={() => setDeletingGuard(guard)}
                          aria-label={`Delete ${guard.full_name}`}
                          title="Delete"
                          className="w-11 px-0"
                        >
                          <Trash2 aria-hidden="true" />
                        </ActionButton>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </Panel>

          <Panel title="Gates" className="lg:order-1">
            <form
              onSubmit={addGate}
              noValidate
              className="flex items-start gap-2.5 border-b border-[#DCE2EA] p-4 sm:px-6"
            >
              <Field id="new-gate" label="New gate" error={newGateError} className="flex-1">
                {(control) => (
                  <input
                    {...control}
                    autoComplete="off"
                    placeholder="Main gate"
                    value={newGate}
                    onChange={(event) => {
                      setNewGate(event.target.value);
                      setNewGateError(null);
                    }}
                    className={controlClass}
                  />
                )}
              </Field>
              <ActionButton
                type="submit"
                size="lg"
                className="mt-[26px]"
                busy={busy === "create-gate"}
                busyLabel="Adding..."
              >
                Add
              </ActionButton>
            </form>
            {data.gates.length === 0 ? (
              <EmptyState icon={DoorOpen} title="No gates yet" />
            ) : (
              <ul className="m-0 list-none divide-y divide-[#DCE2EA] p-0">
                {data.gates.map((gate) => (
                  <li key={gate.id} className="flex items-center gap-2 px-4 py-2.5 sm:px-6">
                    <p className="m-0 min-w-0 flex-1 break-words text-sm font-semibold text-[#0D2842]">
                      {gate.name}
                    </p>
                    <ActionButton
                      tone="secondary"
                      onClick={() => setRenaming(gate)}
                      aria-label={`Rename ${gate.name}`}
                      title="Rename"
                      className="w-11 px-0"
                    >
                      <Pencil aria-hidden="true" />
                    </ActionButton>
                    <ActionButton
                      tone="dangerOutline"
                      onClick={() => setDeletingGate(gate)}
                      aria-label={`Delete ${gate.name}`}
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
      )}

      {guardForm && data && (
        <GuardModal
          guard={guardForm.guard}
          gates={data.gates}
          busy={busy !== null}
          onClose={() => setGuardForm(null)}
          onCreate={async (guard) => {
            if (await createGuard(guard)) setGuardForm(null);
          }}
          onUpdate={async (changes) => {
            if (guardForm.guard && (await updateGuard(guardForm.guard.id, changes))) {
              setGuardForm(null);
            }
          }}
        />
      )}

      {passwordGuard && (
        <GuardPasswordModal
          guard={passwordGuard}
          busy={busy !== null}
          onClose={() => setPasswordGuard(null)}
          onSave={async (password) => {
            if (await changeGuardPassword(passwordGuard, password)) setPasswordGuard(null);
          }}
        />
      )}

      <PromptDialog
        isOpen={renaming !== null}
        title="Rename gate"
        label="Gate name"
        value={renaming?.name}
        confirmLabel="Save name"
        onConfirm={(name) => (renaming ? renameGate(renaming, name.trim()) : undefined)}
        onClose={() => setRenaming(null)}
      />

      <ConfirmDialog
        isOpen={deletingGate !== null}
        title={`Delete ${deletingGate?.name ?? ""}?`}
        description={
          deletingGate && guardsAt(deletingGate.id) > 0
            ? `${guardsAt(deletingGate.id) === 1 ? "1 guard" : `${guardsAt(deletingGate.id)} guards`} will have no fixed gate until you choose another. Posters printed for this gate stop recording it.`
            : "This cannot be undone."
        }
        confirmLabel="Delete gate"
        busyLabel="Deleting..."
        destructive
        onConfirm={() => (deletingGate ? deleteGate(deletingGate) : undefined)}
        onClose={() => setDeletingGate(null)}
      />

      <ConfirmDialog
        isOpen={deletingGuard !== null}
        title={`Delete ${deletingGuard?.full_name ?? ""}'s account?`}
        description="They can no longer sign in. This cannot be undone."
        confirmLabel="Delete account"
        busyLabel="Deleting..."
        destructive
        onConfirm={() => (deletingGuard ? deleteGuard(deletingGuard) : undefined)}
        onClose={() => setDeletingGuard(null)}
      />
    </>
  );
}
