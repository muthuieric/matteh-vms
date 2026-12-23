"use client";

import { useMemo, useState } from "react";
import { Building2, Plus } from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
import { ActionButton } from "@/components/ui/action-button";
import { ConfirmDialog, PromptDialog } from "@/components/ui/dialogs";
import { FilterButtons, Panel, SearchField } from "@/components/ui/list-tools";
import { EmptyState, LoadError, SkeletonRows } from "@/components/ui/states";
import { AddCompanyModal } from "./_components/AddCompanyModal";
import { CompanyList, companyState, type CompanyAction } from "./_components/CompanyTable";
import { VisitorStatsModal } from "./_components/VisitorStatsModal";
import { useCompanies, type Company } from "./_hooks/useCompanies";

const FILTERS = [
  { value: "all", label: "All" },
  { value: "active", label: "Active" },
  { value: "pending", label: "To approve" },
  { value: "locked", label: "Soft locked" },
  { value: "hard_locked", label: "Hard locked" },
] as const;

type Filter = (typeof FILTERS)[number]["value"];

/** What each confirmation says. Archiving asks for the name instead. */
const CONFIRM: Record<
  Exclude<CompanyAction, "archive">,
  { title: string; description: string; confirm: string; busy: string; destructive?: boolean }
> = {
  approve: {
    title: "Approve",
    description:
      "Their free month starts now and their administrator and guards can work at once. We email the contact person if there is an address.",
    confirm: "Approve and start trial",
    busy: "Approving...",
  },
  lock: {
    title: "Soft lock",
    description:
      "Guards keep working at its gates. Its administrators can only open Billing, Support, Building Rules and Departments, until you unlock it or the company pays its bill.",
    confirm: "Soft lock company",
    busy: "Locking...",
    destructive: true,
  },
  unlock: {
    title: "Unlock",
    description: "Its administrators and guards can work again.",
    confirm: "Unlock company",
    busy: "Unlocking...",
  },
  hardLock: {
    title: "Hard lock",
    description:
      "Its gates stop checking visitors in, and its administrators can only open Billing and Support, even when the company pays its bill. Only a platform administrator can remove a hard lock.",
    confirm: "Hard lock company",
    busy: "Locking...",
    destructive: true,
  },
  removeHardLock: {
    title: "Remove the hard lock from",
    description:
      "A soft lock stays on: guards can work again at once, and administrators get full access when the company pays its bill or when you unlock it.",
    confirm: "Remove hard lock",
    busy: "Removing...",
  },
};

export default function ManageCompaniesPage() {
  const api = useCompanies();
  const { companies, busy } = api;
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [adding, setAdding] = useState(false);
  const [viewing, setViewing] = useState<Company | null>(null);
  const [asking, setAsking] = useState<{ company: Company; action: CompanyAction } | null>(null);

  const shown = useMemo(() => {
    const query = search.trim().toLowerCase();
    return (companies ?? []).filter((company) => {
      const state = companyState(company);
      const matchesFilter =
        filter === "all" ||
        state === filter ||
        // An expired company that is not locked can still work.
        (filter === "active" && state === "expired");
      return (
        matchesFilter &&
        (!query ||
          company.name.toLowerCase().includes(query) ||
          (company.contact_email ?? "").toLowerCase().includes(query))
      );
    });
  }, [companies, search, filter]);

  const confirmed = (): Promise<boolean> | void => {
    if (!asking) return;
    const { company, action } = asking;
    switch (action) {
      case "approve":
        return api.approve(company);
      case "lock":
        return api.setLock(company, true);
      case "unlock":
        return api.setLock(company, false);
      case "hardLock":
        return api.setHardLock(company, true);
      case "removeHardLock":
        return api.setHardLock(company, false);
      case "archive":
        return api.archive(company);
    }
  };

  const confirmText = asking && asking.action !== "archive" ? CONFIRM[asking.action] : null;
  const unlockNote =
    asking?.action === "unlock" && asking.company.hard_locked
      ? "This company is also hard locked. It stays blocked until you remove the hard lock too."
      : confirmText?.description;

  return (
    <>
      <PageHeader
        sectionLabel="Platform"
        title="Companies"
        description="Approve new buildings, and lock, unlock or archive the ones you have."
        actions={
          <ActionButton tone="accent" onClick={() => setAdding(true)}>
            <Plus aria-hidden="true" /> Add company
          </ActionButton>
        }
      />

      {api.loadError && (
        <LoadError
          title={companies ? "This list may be out of date" : "Companies are not loaded"}
          message={api.loadError}
          onRetry={() => void api.load()}
          retrying={api.retrying}
        />
      )}

      {(companies || !api.loadError) && (
        <Panel
          title="All companies"
          description={companies ? `${shown.length} of ${companies.length} shown` : undefined}
          tools={
            <>
              <SearchField
                id="company-search"
                label="Search by company or email"
                value={search}
                onChange={setSearch}
                className="sm:w-64"
              />
              <FilterButtons
                label="Show companies"
                options={FILTERS}
                value={filter}
                onChange={setFilter}
              />
            </>
          }
        >
          {!companies ? (
            <SkeletonRows label="Loading companies" />
          ) : shown.length === 0 ? (
            <EmptyState
              icon={Building2}
              title={companies.length === 0 ? "No companies yet" : "No company matches"}
              description={
                companies.length === 0
                  ? "Add the first one, or wait for a building to register."
                  : "Try another name or choose All."
              }
            />
          ) : (
            <CompanyList
              companies={shown}
              busyId={busy}
              onAction={(company, action) => setAsking({ company, action })}
              onViewVisitors={setViewing}
            />
          )}
        </Panel>
      )}

      {adding && (
        <AddCompanyModal
          busy={busy === "create"}
          onCreate={api.create}
          onClose={() => setAdding(false)}
        />
      )}
      {viewing && <VisitorStatsModal company={viewing} onClose={() => setViewing(null)} />}

      <ConfirmDialog
        isOpen={confirmText !== null}
        title={`${confirmText?.title} ${asking?.company.name}?`}
        description={unlockNote}
        confirmLabel={confirmText?.confirm}
        busyLabel={confirmText?.busy}
        destructive={confirmText?.destructive}
        onConfirm={confirmed}
        onClose={() => setAsking(null)}
      />
      <PromptDialog
        isOpen={asking?.action === "archive"}
        title={`Archive ${asking?.company.name}?`}
        label="Its people lose access and it leaves this list. To go on, type the company name."
        mustMatch={asking?.company.name}
        confirmLabel="Archive company"
        destructive
        onConfirm={confirmed}
        onClose={() => setAsking(null)}
      />
    </>
  );
}
