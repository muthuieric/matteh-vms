export function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    value
  );
}

export function assertUuid(value: string, field = "id"): string {
  if (!isUuid(value)) throw new Error(`Invalid ${field}: must be a UUID`);
  return value;
}

export function normalizeKenyanPhone(input: string): string {
  let phone = input.trim().replace(/[\s\-()]/g, "");
  if (phone.startsWith("0")) phone = "+254" + phone.slice(1);
  else if (phone.startsWith("7") || phone.startsWith("1"))
    phone = "+254" + phone;
  else if (phone.startsWith("254")) phone = "+" + phone;
  else if (!phone.startsWith("+")) phone = "+" + phone;
  return phone;
}

export function isValidKenyanPhone(input: string): boolean {
  const normalized = normalizeKenyanPhone(input);
  return /^\+254[17]\d{8}$/.test(normalized);
}

export function clampText(value: string, max: number): string {
  return value.length > max ? value.slice(0, max) : value;
}

export function normalizePlanTier(input: string): string {
  const v = (input || "").toLowerCase().trim();
  if (["basic", "premium", "custom", "trial", "trial_1", "trial_2"].includes(v))
    return v;
  return "basic";
}

export function requireKenyanPhoneNumber(input: string): string {
  const normalized = normalizeKenyanPhone(input);
  if (!isValidKenyanPhone(input)) {
    throw new Error("Invalid phone number format. Use 2547XXXXXXXX or 07XXXXXXXX format.");
  }
  return normalized.replace(/^\+/, "");
}

export const requireUuid = assertUuid;

export function safeNumber(value: unknown, fallback: number): number {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string") {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return fallback;
}