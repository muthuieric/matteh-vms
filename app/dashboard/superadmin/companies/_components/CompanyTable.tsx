import { Archive, Ban, BarChart3, CheckCircle2, Lock, Unlock } from "lucide-react";
import { CompanyLogo } from "@/components/CompanyLogo";
import { ActionButton } from "@/components/ui/action-button";
import { StatusBadge, type BadgeTone } from "@/components/ui/list-tools";
import type { Company } from "../_hooks/useCompanies";

export type CompanyAction = "approve" | "lock" | "unlock" | "hardLock" | "removeHardLock" | "archive";

export type CompanyState = "pending" | "hard_locked" | "locked" | "expired" | "active";

export function companyState(company: Company): CompanyState {
  if (company.subscription_status === "pending_approval") return "pending";
  if (company.hard_locked) return "hard_locked";
  if (company.is_locked) return "locked";
  const expired =
    Boolean(company.subscription_ends_at) &&
    new Date(company.subscription_ends_at as string) < new Date();
  return expired ? "expired" : "active";
}

const PLAN: Record<string, string> = { trial: "Free trial", paid: "Paid", basic: "Paid" };

function badge(company: Company): { tone: BadgeTone; label: string } {
  switch (companyState(company)) {
    case "pending":
      return { tone: "waiting", label: "Waiting for approval" };
    case "hard_locked":
      return { tone: "bad", label: "Hard locked" };
    case "locked":
      return { tone: "bad", label: "Locked" };
    case "expired":
      return { tone: "waiting", label: "Expired" };
    case "active": {
      // Without an end date nothing has been paid for yet, as on the Billing page.
      const plan = company.subscription_ends_at ? PLAN[company.subscription_status ?? ""] : null;
      return plan ? { tone: "good", label: plan } : { tone: "waiting", label: "Unpaid" };
    }
  }
}

const day = (value: string) =>
  new Date(value).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

export function CompanyList({
  companies,
  busyId,
  onAction,
  onViewVisitors,
}: {
  companies: Company[];
  /** The company a request is running for; every row waits for it. */
  busyId: string | null;
  onAction: (company: Company, action: CompanyAction) => void;
  onViewVisitors: (company: Company) => void;
}) {
  return (
    <ul className="m-0 list-none divide-y divide-[#DCE2EA] p-0">
      {companies.map((company) => {
        const { tone, label } = badge(company);
        const contact = [company.contact_name, company.contact_email, company.contact_phone].filter(
          Boolean
        );
        const act = (action: CompanyAction) => () => onAction(company, action);
        const disabled = busyId !== null;
        return (
          <li
            key={company.id}
            aria-busy={busyId === company.id || undefined}
            className="flex flex-col gap-3 px-4 py-4 sm:px-6 xl:flex-row xl:items-center xl:justify-between"
          >
            <div className="flex min-w-0 items-start gap-3">
              <CompanyLogo src={company.logo_url} name={company.name} size={40} />
              <div className="min-w-0 text-sm text-[#4A5B70]">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="m-0 min-w-0 break-words text-base font-bold text-[#0D2842]">
                    {company.name}
                  </h3>
                  <StatusBadge tone={tone}>{label}</StatusBadge>
                </div>
                <p className="m-0 mt-1 break-words">
                  {contact.length > 0 ? contact.join(" · ") : "No contact details"}
                </p>
                <p className="m-0 mt-0.5 break-words">
                  {company.address ? `${company.address} · ` : ""}Added {day(company.created_at)}
                  {company.subscription_ends_at
                    ? ` · Active until ${day(company.subscription_ends_at)}`
                    : ""}
                </p>
              </div>
            </div>

            <div
              role="group"
              aria-label={`Actions for ${company.name}`}
              className="flex flex-wrap gap-2 xl:shrink-0 xl:justify-end"
            >
              {company.subscription_status === "pending_approval" ? (
                <ActionButton size="sm" disabled={disabled} onClick={act("approve")}>
                  <CheckCircle2 aria-hidden="true" /> Approve and start trial
                </ActionButton>
              ) : (
                <>
                  <ActionButton
                    tone="secondary"
                    size="sm"
                    onClick={() => onViewVisitors(company)}
                  >
                    <BarChart3 aria-hidden="true" /> Visitors
                  </ActionButton>
                  {company.is_locked ? (
                    <ActionButton
                      tone="secondary"
                      size="sm"
                      disabled={disabled}
                      onClick={act("unlock")}
                    >
                      <Unlock aria-hidden="true" /> Unlock
                    </ActionButton>
                  ) : (
                    <ActionButton
                      tone="dangerOutline"
                      size="sm"
                      disabled={disabled}
                      onClick={act("lock")}
                    >
                      <Lock aria-hidden="true" /> Lock
                    </ActionButton>
                  )}
                  {company.hard_locked ? (
                    <ActionButton
                      tone="secondary"
                      size="sm"
                      disabled={disabled}
                      onClick={act("removeHardLock")}
                    >
                      <Ban aria-hidden="true" /> Remove hard lock
                    </ActionButton>
                  ) : company.is_locked ? (
                    <ActionButton
                      tone="dangerOutline"
                      size="sm"
                      disabled={disabled}
                      onClick={act("hardLock")}
                    >
                      <Ban aria-hidden="true" /> Hard lock
                    </ActionButton>
                  ) : null}
                  <ActionButton
                    tone="dangerOutline"
                    size="sm"
                    disabled={disabled}
                    onClick={act("archive")}
                  >
                    <Archive aria-hidden="true" /> Archive
                  </ActionButton>
                </>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
