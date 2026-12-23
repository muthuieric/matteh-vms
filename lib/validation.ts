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

// ---------------------------------------------------------------------------
// Shared validation schemas (zod is not a dependency of this project; these
// pure functions serve the same role and are used across API routes).
// ---------------------------------------------------------------------------

export type ValidationResult<T> = { ok: true; data: T } | { ok: false; error: string };

function requireString(value: unknown, field: string, max?: number): ValidationResult<string> {
  if (typeof value !== "string" || !value.trim()) {
    return { ok: false, error: `${field} is required` };
  }
  const trimmed = value.trim();
  if (max !== undefined && trimmed.length > max) {
    return { ok: false, error: `${field} must be at most ${max} characters` };
  }
  return { ok: true, data: trimmed };
}

export function validateVisitorRegistration(body: unknown): ValidationResult<{
  name: string;
  phone?: string;
  idNumber?: string;
  vehicleReg?: string;
  purpose?: string;
  hostId?: string;
  gateId?: string;
}> {
  if (!body || typeof body !== "object") {
    return { ok: false, error: "Invalid request body" };
  }
  const b = body as Record<string, unknown>;
  const name = requireString(b.name, "name", 160);
  if (!name.ok) return name;
  const phoneRes = b.phone !== undefined ? requireString(b.phone, "phone", 32) : ({ ok: true, data: undefined } as ValidationResult<string | undefined>);
  if (!phoneRes.ok) return phoneRes;
  const idNumberRes = b.idNumber !== undefined ? requireString(b.idNumber, "idNumber", 64) : ({ ok: true, data: undefined } as ValidationResult<string | undefined>);
  if (!idNumberRes.ok) return idNumberRes;
  const vehicleRegRes = b.vehicleReg !== undefined ? requireString(b.vehicleReg, "vehicleReg", 32) : ({ ok: true, data: undefined } as ValidationResult<string | undefined>);
  if (!vehicleRegRes.ok) return vehicleRegRes;
  const purposeRes = b.purpose !== undefined ? requireString(b.purpose, "purpose", 500) : ({ ok: true, data: undefined } as ValidationResult<string | undefined>);
  if (!purposeRes.ok) return purposeRes;
  return {
    ok: true,
    data: {
      name: name.data,
      phone: phoneRes.data,
      idNumber: idNumberRes.data,
      vehicleReg: vehicleRegRes.data,
      purpose: purposeRes.data,
      hostId: typeof b.hostId === "string" ? b.hostId : undefined,
      gateId: typeof b.gateId === "string" ? b.gateId : undefined,
    },
  };
}

export function validateRedFlag(body: unknown): ValidationResult<{
  name: string;
  idNumber?: string;
  phone?: string;
  vehicleReg?: string;
  reason?: string;
  action?: string;
  reviewAt?: string;
  expiresAt?: string;
}> {
  if (!body || typeof body !== "object") {
    return { ok: false, error: "Invalid request body" };
  }
  const b = body as Record<string, unknown>;
  const name = requireString(b.name, "name", 160);
  if (!name.ok) return name;
  const idNumberRes = b.idNumber !== undefined ? requireString(b.idNumber, "idNumber", 64) : ({ ok: true, data: undefined } as ValidationResult<string | undefined>);
  if (!idNumberRes.ok) return idNumberRes;
  const phoneRes = b.phone !== undefined ? requireString(b.phone, "phone", 32) : ({ ok: true, data: undefined } as ValidationResult<string | undefined>);
  if (!phoneRes.ok) return phoneRes;
  const vehicleRegRes = b.vehicleReg !== undefined ? requireString(b.vehicleReg, "vehicleReg", 32) : ({ ok: true, data: undefined } as ValidationResult<string | undefined>);
  if (!vehicleRegRes.ok) return vehicleRegRes;
  const reasonRes = b.reason !== undefined ? requireString(b.reason, "reason", 500) : ({ ok: true, data: undefined } as ValidationResult<string | undefined>);
  if (!reasonRes.ok) return reasonRes;
  const actionRes = b.action !== undefined ? requireString(b.action, "action", 32) : ({ ok: true, data: "deny_entry" } as ValidationResult<string | undefined>);
  if (!actionRes.ok) return actionRes;
  return {
    ok: true,
    data: {
      name: name.data,
      idNumber: idNumberRes.data,
      phone: phoneRes.data,
      vehicleReg: vehicleRegRes.data,
      reason: reasonRes.data,
      action: actionRes.data,
      reviewAt: typeof b.reviewAt === "string" ? b.reviewAt : undefined,
      expiresAt: typeof b.expiresAt === "string" ? b.expiresAt : undefined,
    },
  };
}

export function validateCompanyId(value: unknown): ValidationResult<string> {
  const r = requireString(value, "companyId");
  if (!r.ok) return r;
  return isUuid(r.data) ? { ok: true, data: r.data } : { ok: false, error: "companyId must be a valid UUID" };
}

export function validateUuid(value: unknown, field = "id"): ValidationResult<string> {
  return isUuid(value)
    ? { ok: true, data: value as string }
    : { ok: false, error: `${field} must be a valid UUID` };
}
