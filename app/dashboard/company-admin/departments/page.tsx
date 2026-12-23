"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Building2, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
import { ActionButton } from "@/components/ui/action-button";
import { ConfirmDialog, PromptDialog } from "@/components/ui/dialogs";
import { controlClass, Field, focusFirstInvalid } from "@/components/ui/field";
import { Panel, SearchField } from "@/components/ui/list-tools";
import { Modal } from "@/components/ui/modal";
import { EmptyState, LoadError, SkeletonRows } from "@/components/ui/states";
import { useAction } from "@/hooks/useAction";
import { useCompanyProfile } from "@/hooks/useCompanyProfile";
import { requestJson } from "@/lib/request-json";
import { userMessage } from "@/lib/user-message";

type Department = { id: string; name: string };
type Host = {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
  department_id: string;
};
type HostForm = { department: Department; host: Host | null };
type Removal = { kind: "department" | "host"; id: string; name: string; hostCount: number };

const includes = (value: string | null, query: string) =>
  value?.toLowerCase().includes(query) ?? false;

export default function DepartmentsPage() {
  const { companyId } = useCompanyProfile();
  const { busy, run } = useAction();
  const [list, setList] = useState<{ departments: Department[]; hosts: Host[] } | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [retrying, setRetrying] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  const [newDepartment, setNewDepartment] = useState("");
  const [newDepartmentError, setNewDepartmentError] = useState<string | null>(null);
  const [renaming, setRenaming] = useState<Department | null>(null);
  const [hostForm, setHostForm] = useState<HostForm | null>(null);
  const [removal, setRemoval] = useState<Removal | null>(null);

  const load = useCallback(async () => {
    if (!companyId) return;
    setRetrying(true);
    try {
      const fallback = "Departments and hosts could not be loaded.";
      const [departments, hosts] = await Promise.all([
        requestJson<{ data: Department[] }>(
          `/api/departments?company_id=${companyId}`,
          fallback,
          {},
          { cacheTtlMs: 30000 }
        ),
        requestJson<{ data: Host[] }>(
          `/api/hosts?company_id=${companyId}`,
          fallback,
          {},
          { cacheTtlMs: 30000 }
        ),
      ]);
      setList({ departments: departments.data, hosts: hosts.data });
      setLoadError(null);
    } catch (error) {
      setLoadError(userMessage(error, "Departments and hosts could not be loaded."));
    } finally {
      setRetrying(false);
    }
  }, [companyId]);

  useEffect(() => {
    const timer = setTimeout(() => void load(), 0);
    return () => clearTimeout(timer);
  }, [load]);

  const addDepartment = async (event: React.FormEvent) => {
    event.preventDefault();
    const name = newDepartment.trim();
    if (!name) {
      setNewDepartmentError("Enter a name for the department.");
      return;
    }
    const added = await run(
      "add-department",
      async () => {
        const { data } = await requestJson<{ data: Department }>(
          "/api/departments",
          "The department was not added.",
          { method: "POST", body: { company_id: companyId, name } }
        );
        setList((current) =>
          current ? { ...current, departments: [...current.departments, data] } : current
        );
      },
      { success: `${name} added`, failure: "Department not added" }
    );
    if (added) setNewDepartment("");
  };

  const renameDepartment = (department: Department, name: string) =>
    run(
      "rename-department",
      async () => {
        await requestJson("/api/departments", "The name was not changed.", {
          method: "PUT",
          body: { id: department.id, name },
        });
        setList((current) =>
          current
            ? {
                ...current,
                departments: current.departments.map((item) =>
                  item.id === department.id ? { ...item, name } : item
                ),
              }
            : current
        );
      },
      { success: "Name changed", failure: "Name not changed" }
    );

  const remove = ({ kind, id, name }: Removal) =>
    run(
      "remove",
      async () => {
        await requestJson(`/api/${kind}s?id=${id}`, `${name} was not deleted.`, {
          method: "DELETE",
        });
        setList((current) =>
          current
            ? {
                departments: current.departments.filter((item) => item.id !== id),
                hosts: current.hosts.filter((host) => host.id !== id && host.department_id !== id),
              }
            : current
        );
      },
      { success: `${name} deleted`, failure: `${name} not deleted` }
    );

  const saveHost = async (
    { department, host }: HostForm,
    values: { name: string; phone: string; email: string }
  ) => {
    const saved = await run(
      "save-host",
      async () => {
        const { data } = await requestJson<{ data?: Host }>("/api/hosts", "The host was not saved.", {
          method: host ? "PUT" : "POST",
          body: host
            ? { id: host.id, ...values }
            : { company_id: companyId, department_id: department.id, ...values },
        });
        setList((current) => {
          if (!current) return current;
          if (host) {
            return {
              ...current,
              hosts: current.hosts.map((item) =>
                item.id === host.id ? { ...item, ...values } : item
              ),
            };
          }
          return data ? { ...current, hosts: [...current.hosts, data] } : current;
        });
      },
      { success: `${values.name} saved`, failure: "Host not saved" }
    );
    if (saved) setHostForm(null);
  };

  const query = searchQuery.trim().toLowerCase();
  const shown = (list?.departments ?? [])
    .map((department) => {
      const all = list!.hosts.filter((host) => host.department_id === department.id);
      const wholeDepartment = includes(department.name, query);
      const hosts = wholeDepartment
        ? all
        : all.filter(
            (host) =>
              includes(host.name, query) || includes(host.phone, query) || includes(host.email, query)
          );
      return { ...department, hosts, total: all.length, visible: wholeDepartment || hosts.length > 0 };
    })
    .filter((department) => department.visible);

  return (
    <>
      <PageHeader
        sectionLabel="Host directory"
        title="Departments and hosts"
        description="Visitors choose who they are visiting from this list."
      />

      {loadError && (
        <LoadError
          title="Departments not loaded"
          message={loadError}
          onRetry={() => void load()}
          retrying={retrying}
        />
      )}

      {!list && !loadError && <SkeletonRows label="Loading departments and hosts" />}

      {list && (
        <>
          <section className="grid gap-4 rounded-[12px] border border-[#DCE2EA] bg-white p-4 sm:p-6 lg:grid-cols-2">
            <form onSubmit={addDepartment} noValidate className="flex items-start gap-2.5">
              <Field
                id="new-department"
                label="New department"
                error={newDepartmentError}
                className="flex-1"
              >
                {(control) => (
                  <input
                    {...control}
                    autoComplete="off"
                    placeholder="Human Resources"
                    value={newDepartment}
                    onChange={(event) => {
                      setNewDepartment(event.target.value);
                      setNewDepartmentError(null);
                    }}
                    className={controlClass}
                  />
                )}
              </Field>
              <ActionButton
                type="submit"
                size="lg"
                className="mt-[26px]"
                busy={busy === "add-department"}
                busyLabel="Adding..."
              >
                Add
              </ActionButton>
            </form>
            {list.departments.length > 0 && (
              <div>
                <p className="m-0 mb-1.5 text-sm font-medium text-[#0D2842]">
                  {list.departments.length} {list.departments.length === 1 ? "department" : "departments"},{" "}
                  {list.hosts.length} {list.hosts.length === 1 ? "host" : "hosts"}
                </p>
                <SearchField
                  id="department-search"
                  label="Search departments and hosts"
                  placeholder="Department, name, phone, email"
                  value={searchQuery}
                  onChange={setSearchQuery}
                />
              </div>
            )}
          </section>

          {list.departments.length === 0 && (
            <Panel title="Departments">
              <EmptyState
                icon={Building2}
                title="No departments yet"
                description="Add the first one above, then add the people visitors come to see."
              />
            </Panel>
          )}

          {list.departments.length > 0 && shown.length === 0 && (
            <Panel title="Departments">
              <EmptyState
                icon={Search}
                title={`Nothing matches "${searchQuery}"`}
                action={
                  <ActionButton tone="secondary" onClick={() => setSearchQuery("")}>
                    Clear search
                  </ActionButton>
                }
              />
            </Panel>
          )}

          {shown.map((department) => (
            <Panel
              key={department.id}
              title={department.name}
              description={department.total === 1 ? "1 host" : `${department.total} hosts`}
              tools={
                <div className="flex flex-wrap gap-2">
                  <ActionButton
                    size="sm"
                    onClick={() => setHostForm({ department, host: null })}
                    aria-label={`Add a host to ${department.name}`}
                  >
                    <Plus aria-hidden="true" /> Add host
                  </ActionButton>
                  <ActionButton
                    tone="secondary"
                    size="sm"
                    onClick={() => setRenaming(department)}
                    aria-label={`Rename ${department.name}`}
                  >
                    <Pencil aria-hidden="true" /> Rename
                  </ActionButton>
                  <ActionButton
                    tone="dangerOutline"
                    size="sm"
                    onClick={() =>
                      setRemoval({
                        kind: "department",
                        id: department.id,
                        name: department.name,
                        hostCount: department.total,
                      })
                    }
                    aria-label={`Delete ${department.name}`}
                  >
                    <Trash2 aria-hidden="true" /> Delete
                  </ActionButton>
                </div>
              }
            >
              {department.hosts.length === 0 ? (
                <p className="m-0 px-4 py-6 text-sm text-[#4A5B70] sm:px-6">
                  No hosts yet. Visitors cannot choose this department until you add one.
                </p>
              ) : (
                <ul className="m-0 list-none divide-y divide-[#DCE2EA] p-0">
                  {department.hosts.map((host) => (
                    <li
                      key={host.id}
                      className="flex items-center justify-between gap-3 px-4 py-3 sm:px-6"
                    >
                      <div className="min-w-0">
                        <p className="m-0 break-words font-semibold text-[#0D2842]">{host.name}</p>
                        <p className="m-0 mt-0.5 break-words text-sm text-[#4A5B70]">
                          {[host.phone, host.email].filter(Boolean).join(" · ") ||
                            "No contact details"}
                        </p>
                      </div>
                      <div className="flex shrink-0 gap-2">
                        <ActionButton
                          tone="secondary"
                          onClick={() => setHostForm({ department, host })}
                          aria-label={`Edit ${host.name}`}
                          title="Edit"
                          className="w-11 px-0"
                        >
                          <Pencil aria-hidden="true" />
                        </ActionButton>
                        <ActionButton
                          tone="dangerOutline"
                          onClick={() =>
                            setRemoval({ kind: "host", id: host.id, name: host.name, hostCount: 0 })
                          }
                          aria-label={`Delete ${host.name}`}
                          title="Delete"
                          className="w-11 px-0"
                        >
                          <Trash2 aria-hidden="true" />
                        </ActionButton>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
          ))}
        </>
      )}

      {hostForm && (
        <HostModal
          form={hostForm}
          busy={busy === "save-host"}
          onClose={() => setHostForm(null)}
          onSave={(values) => void saveHost(hostForm, values)}
        />
      )}

      <PromptDialog
        isOpen={renaming !== null}
        title="Rename department"
        label="Department name"
        value={renaming?.name}
        confirmLabel="Save name"
        onConfirm={(name) => (renaming ? renameDepartment(renaming, name.trim()) : undefined)}
        onClose={() => setRenaming(null)}
      />

      <ConfirmDialog
        isOpen={removal !== null}
        title={`Delete ${removal?.name ?? ""}?`}
        description={
          removal?.kind === "department" && removal.hostCount > 0
            ? `Its ${removal.hostCount === 1 ? "host is" : `${removal.hostCount} hosts are`} deleted too. This cannot be undone.`
            : "This cannot be undone."
        }
        confirmLabel="Delete"
        busyLabel="Deleting..."
        destructive
        onConfirm={() => (removal ? remove(removal) : undefined)}
        onClose={() => setRemoval(null)}
      />
    </>
  );
}

function HostModal({
  form: { department, host },
  busy,
  onClose,
  onSave,
}: {
  form: HostForm;
  busy: boolean;
  onClose: () => void;
  onSave: (values: { name: string; phone: string; email: string }) => void;
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const [name, setName] = useState(host?.name ?? "");
  const [phone, setPhone] = useState(host?.phone ?? "");
  const [email, setEmail] = useState(host?.email ?? "");
  const [errors, setErrors] = useState<{ name?: string; email?: string }>({});

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (busy) return;
    const problems: typeof errors = {};
    if (!name.trim()) problems.name = "Enter the host's name.";
    if (email.trim() && !/^\S+@\S+\.\S+$/.test(email.trim())) {
      problems.email = "Enter a full email address, or leave it empty.";
    }
    setErrors(problems);
    if (Object.keys(problems).length > 0) {
      focusFirstInvalid(formRef.current);
      return;
    }
    onSave({ name: name.trim(), phone: phone.trim(), email: email.trim() });
  };

  return (
    <Modal
      eyebrow={department.name}
      title={host ? `Edit ${host.name}` : "Add a host"}
      onClose={onClose}
      busy={busy}
      closeOnBackdrop={false}
    >
      <form ref={formRef} onSubmit={submit} className="space-y-4" noValidate>
        <Field id="host-name" label="Name" required error={errors.name}>
          {(control) => (
            <input
              {...control}
              autoFocus
              autoComplete="off"
              aria-required="true"
              value={name}
              onChange={(event) => setName(event.target.value)}
              className={controlClass}
            />
          )}
        </Field>
        <Field id="host-phone" label="Phone number">
          {(control) => (
            <input
              {...control}
              type="tel"
              autoComplete="off"
              placeholder="0712 345 678"
              value={phone}
              onChange={(event) => setPhone(event.target.value)}
              className={controlClass}
            />
          )}
        </Field>
        <Field id="host-email" label="Email" error={errors.email}>
          {(control) => (
            <input
              {...control}
              type="email"
              autoComplete="off"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              className={controlClass}
            />
          )}
        </Field>
        <ActionButton type="submit" size="lg" className="w-full" busy={busy} busyLabel="Saving...">
          Save host
        </ActionButton>
      </form>
    </Modal>
  );
}
