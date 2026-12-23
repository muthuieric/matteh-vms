/**
 * soft: the gates keep working, and an administrator can open SOFT_LOCK_ADMIN_PAGES only.
 * hard: guards and visitors are stopped too, and an administrator can only pay or ask for help.
 */
export type CompanyLock = "soft" | "hard" | null;

/** The one definition of a locked company, shared by the API and the dashboards. */
export function companyLock(
  company:
    | {
        is_locked?: boolean | null;
        hard_locked?: boolean | null;
        /** The browser may not read this column, so only the API passes it. */
        subscription_status?: string | null;
      }
    | null
    | undefined
): CompanyLock {
  if (company?.hard_locked) return "hard";
  if (!company?.is_locked) return null;
  // A company that nobody has approved yet must not start working at its gates.
  return company.subscription_status === "pending_approval" ? "hard" : "soft";
}

const ADMIN = "/dashboard/company-admin";

export const SOFT_LOCK_ADMIN_PAGES = [
  `${ADMIN}/support`,
  `${ADMIN}/billing`,
  `${ADMIN}/rules`,
  `${ADMIN}/departments`,
];
const HARD_LOCK_ADMIN_PAGES = [
  `${ADMIN}/support`,
  `${ADMIN}/billing`,
  `${ADMIN}/payment-success`,
];

/** The API enforces the same in lib/api-auth.ts. */
export function isAdminPageOpen(path: string, lock: CompanyLock): boolean {
  if (!lock) return true;
  const open = lock === "soft" ? SOFT_LOCK_ADMIN_PAGES : HARD_LOCK_ADMIN_PAGES;
  return open.some((page) => path === page || path.startsWith(`${page}/`));
}
