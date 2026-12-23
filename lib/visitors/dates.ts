const EAT_OFFSET_MS = 3 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

/** Today's date in Kenya as YYYY-MM-DD. */
export function kenyaToday(now = new Date()): string {
  return new Date(now.getTime() + EAT_OFFSET_MS).toISOString().slice(0, 10);
}

/** The instant a Kenyan calendar day starts. */
export function kenyaDayStart(date = kenyaToday()): Date {
  return new Date(Date.parse(`${date}T00:00:00Z`) - EAT_OFFSET_MS);
}

export function kenyaDayEnd(date = kenyaToday()): Date {
  return new Date(kenyaDayStart(date).getTime() + DAY_MS);
}

/** Accepts a real calendar date from today up to 90 days ahead. */
export function parseVisitDate(value: unknown): string | null {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const parsed = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value) return null;
  const today = kenyaToday();
  const latest = new Date(Date.parse(`${today}T00:00:00Z`) + 90 * DAY_MS).toISOString().slice(0, 10);
  return value >= today && value <= latest ? value : null;
}
