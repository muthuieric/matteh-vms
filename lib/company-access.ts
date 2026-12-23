/** The one definition of a locked company, shared by the API and the dashboards. */
export function isCompanyLocked(
  company: { is_locked?: boolean | null; hard_locked?: boolean | null } | null | undefined
): boolean {
  return Boolean(company?.is_locked || company?.hard_locked);
}
