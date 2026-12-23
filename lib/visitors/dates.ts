const EAT_OFFSET_MS = 3 * 60 * 60 * 1000;

/** Today's date in Kenya as YYYY-MM-DD. */
export function kenyaToday(now = new Date()): string {
  return new Date(now.getTime() + EAT_OFFSET_MS).toISOString().slice(0, 10);
}

/** The instant a Kenyan calendar day starts. */
export function kenyaDayStart(date = kenyaToday()): Date {
  return new Date(Date.parse(`${date}T00:00:00Z`) - EAT_OFFSET_MS);
}
