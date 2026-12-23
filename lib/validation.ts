export const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const SAFE_REF_REGEX = /^[A-Za-z0-9._-]{3,128}$/;

export function isValidEmail(value: string): boolean {
  return EMAIL_REGEX.test(value.trim());
}

export function sanitizeSafeReference(value: unknown): string {
  if (typeof value !== "string") return "";
  const trimmed = value.trim();
  return SAFE_REF_REGEX.test(trimmed) ? trimmed : "";
}

export function isUuid(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      value
    )
  );
}

export function assertUuid(value: unknown, field = "id"): string {
  if (!isUuid(value)) throw new Error(`Invalid ${field}: must be a UUID`);
  return value;
}

/** Returns E.164 form (+2547... or +2541...) for every usual Kenyan spelling. */
export function normalizeKenyanPhone(input: string): string {
  let phone = input.trim().replace(/[\s\-().]/g, "");
  if (phone.startsWith("00")) phone = "+" + phone.slice(2);
  else if (phone.startsWith("0")) phone = "+254" + phone.slice(1);
  else if (phone.startsWith("7") || phone.startsWith("1"))
    phone = "+254" + phone;
  else if (phone.startsWith("254")) phone = "+" + phone;
  else if (!phone.startsWith("+")) phone = "+" + phone;
  // Phone inputs that add 254 themselves often receive the leading 0 as well.
  return phone.replace(/^\+2540(?=[17]\d{8}$)/, "+254");
}

export function isValidKenyanPhone(input: string): boolean {
  const normalized = normalizeKenyanPhone(input);
  return /^\+254[17]\d{8}$/.test(normalized);
}

/** Any international number in +<country><number> form. */
export function isValidPhone(normalized: string): boolean {
  return normalized.startsWith("+254")
    ? isValidKenyanPhone(normalized)
    : /^\+[1-9]\d{7,14}$/.test(normalized);
}

export function clampText(value: string, max: number): string {
  return value.length > max ? value.slice(0, max) : value;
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

export function isSafeHttpUrl(value: unknown): boolean {
  if (typeof value !== "string" || !value.trim()) return false;
  try {
    const url = new URL(value.trim());
    return url.protocol === "https:" || url.protocol === "http:";
  } catch {
    return false;
  }
}
