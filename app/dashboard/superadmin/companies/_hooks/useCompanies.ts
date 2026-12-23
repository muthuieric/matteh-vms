"use client";

import { useCallback, useState } from "react";
import { useAction } from "@/hooks/useAction";
import { useCompanyActivity } from "@/hooks/useCompanyActivity";
import { requestJson } from "@/lib/request-json";
import { userMessage } from "@/lib/user-message";

export type Company = {
  id: string;
  name: string;
  logo_url?: string | null;
  address?: string | null;
  contact_name?: string | null;
  contact_email?: string | null;
  contact_phone?: string | null;
  created_at: string;
  subscription_status: string | null;
  is_locked: boolean;
  hard_locked: boolean;
  subscription_ends_at?: string | null;
};

export type StartPlan = "trial_1" | "trial_2" | "basic" | "none";

export function useCompanies() {
  const { busy, run } = useAction();
  const [companies, setCompanies] = useState<Company[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [retrying, setRetrying] = useState(false);

  const load = useCallback(async () => {
    setRetrying(true);
    try {
      const result = await requestJson<{ companies: Company[] }>(
        "/api/superadmin/companies",
        "Companies could not be loaded."
      );
      setCompanies(result.companies);
      setLoadError(null);
    } catch (error) {
      setLoadError(userMessage(error, "Companies could not be loaded."));
    } finally {
      setRetrying(false);
    }
  }, []);
  useCompanyActivity(load);

  const create = (name: string, plan: StartPlan) =>
    run(
      "create",
      async () => {
        await requestJson("/api/superadmin/companies", "The company was not created.", {
          method: "POST",
          body: { name, plan },
        });
        await load();
      },
      {
        success: `${name} created`,
        failure: "Company not created",
        advice: "What you entered is still in the form. Try again.",
      }
    );

  const setLock = (company: Company, locked: boolean) =>
    run(
      company.id,
      async () => {
        await requestJson(
          `/api/superadmin/companies/${company.id}/lock`,
          "The lock was not changed.",
          { method: "PATCH", body: { is_locked: locked } }
        );
        await load();
      },
      {
        success: `${company.name} ${locked ? "soft locked" : "unlocked"}`,
        failure: `${company.name} not ${locked ? "locked" : "unlocked"}`,
      }
    );

  /** The soft lock stays on in both directions. */
  const setHardLock = (company: Company, hardLocked: boolean) =>
    run(
      company.id,
      async () => {
        await requestJson(
          `/api/superadmin/companies/${company.id}/lock`,
          "The hard lock was not changed.",
          { method: "PATCH", body: { hard_locked: hardLocked, is_locked: true } }
        );
        await load();
      },
      {
        success: hardLocked
          ? `${company.name} hard locked`
          : `Hard lock removed from ${company.name}`,
        failure: "Hard lock not changed",
      }
    );

  const approve = (company: Company) =>
    run(
      company.id,
      async () => {
        await requestJson("/api/companies/approve", "The company was not approved.", {
          method: "POST",
          body: { companyId: company.id },
        });
        await load();
      },
      { success: `${company.name} approved`, failure: `${company.name} not approved` }
    );

  const archive = (company: Company) =>
    run(
      company.id,
      async () => {
        await requestJson(`/api/companies/${company.id}`, "The company was not archived.", {
          method: "DELETE",
        });
        await load();
      },
      { success: `${company.name} archived`, failure: `${company.name} not archived` }
    );

  return {
    companies,
    loadError,
    retrying,
    load,
    busy,
    create,
    setLock,
    setHardLock,
    approve,
    archive,
  };
}
