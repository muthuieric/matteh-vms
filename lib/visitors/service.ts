import type { SupabaseClient } from "@supabase/supabase-js";
import { runAfterResponse } from "@/lib/after-response";
import { ApiAuthError, type AuthContext } from "@/lib/api-auth";
import { assertBelongsToCompany } from "@/lib/api-resources";
import { logAudit } from "@/lib/audit-log";
import { decryptField, encryptField, hashField, last4, sealCustomData } from "@/lib/crypto-fields";
import { sendHostArrivalEmail } from "@/lib/email";
import { distributedRateLimit } from "@/lib/rate-limit";
import { sendSms } from "@/lib/sms";
import { deletePhotos, isVisitorPhotoKey } from "@/lib/storage";
import {
  clampText,
  isUuid,
  isValidKenyanPhone,
  isValidPhone,
  normalizeKenyanPhone,
} from "@/lib/validation";
import {
  cleanVisitorCode,
  deleteVisitorCodes,
  issueVisitorCode,
  lastSmsCodeAt,
  SMS_CODE_TTL_MS,
  verifyVisitorCode,
} from "@/lib/visitors/codes";
import { loadCompanyRules, type CompanyRules } from "@/lib/visitors/company-rules";
import { blocksEntry, findRedFlags, queryRedFlags, type RedFlagMatch } from "@/lib/visitors/red-flags";
import { RESEND_COOLDOWN_SECONDS, type MissingDetail } from "@/lib/visitors/types";

const DOCUMENT_TYPES = ["National ID", "Passport", "Driver's License"];
const RESTRICTED_MESSAGE = "Access is restricted by building security. Please speak to the guard.";

type Actor = Pick<AuthContext, "userId" | "role"> | null;

export type CreatedVisitor = { id: string; status: "pending" };

function text(value: unknown, max: number): string {
  return typeof value === "string" ? clampText(value.trim(), max) : "";
}

/** Staff are told why; the visitor is only sent to the guard. */
function restrictedMessage(flags: RedFlagMatch[], actor: Actor): string {
  return actor
    ? `Visitor restricted: ${flags[0]?.reason || "restricted by management"}.`
    : RESTRICTED_MESSAGE;
}

function customAnswers(value: unknown, rules: CompanyRules): Record<string, string> {
  if (!value || typeof value !== "object") return {};
  const answers = value as Record<string, unknown>;
  return Object.fromEntries(
    rules.customFields
      .map((field) => [field.id, text(answers[field.id], 500)] as const)
      .filter(([, answer]) => answer !== "")
  );
}

/** Encrypted copy, search hash and last four digits for one identifier. */
export function protectedColumns(
  column: "phone" | "id_number" | "vehicle_reg",
  typed: string | null
): Record<string, string | null> {
  // Restricted ID numbers are kept without spaces, and the check at the gate compares hashes.
  const value = column === "id_number" ? (typed?.replace(/\s+/g, "") ?? null) : typed;
  return {
    [`${column}_encrypted`]: value ? encryptField(value) : null,
    [`${column}_hash`]: value ? hashField(value) : null,
    [`${column}_last4`]: value ? last4(value) : null,
  };
}

async function requireHost(
  supabase: SupabaseClient,
  companyId: string,
  hostId: unknown
): Promise<{ id: string; name: string; email: string | null } | null> {
  if (!hostId) return null;
  if (!isUuid(hostId)) throw new ApiAuthError("Host not found.", 404);
  const { data, error } = await supabase
    .from("hosts")
    .select("id, name, email")
    .eq("id", hostId)
    .eq("company_id", companyId)
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new ApiAuthError("Host not found.", 404);
  return data;
}

async function requirePhotoKey(
  supabase: SupabaseClient,
  companyId: string,
  value: unknown
): Promise<string | null> {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value !== "string" || !isVisitorPhotoKey(value, companyId)) {
    throw new ApiAuthError("The photo is not valid. Please take it again.", 400);
  }
  const { data, error } = await supabase
    .from("visitors")
    .select("id")
    .eq("photo_key", value)
    .limit(1);
  if (error) throw error;
  if (data?.length) throw new ApiAuthError("The photo is not valid. Please take it again.", 400);
  return value;
}

/**
 * The only way a visitor record is created. Applies the building's rules,
 * refuses restricted people and never stores identifiers as plain text.
 * A failed restriction check throws, which refuses the visit. The visitor then waits
 * in the guard's list, whoever filled in the form; the entry code is texted when the
 * guard presses Verify. The host's email and the audit row follow after the response.
 */
export async function createVisitor(
  supabase: SupabaseClient,
  companyId: string,
  body: Record<string, unknown>,
  actor: Actor
): Promise<CreatedVisitor> {
  const rules = await loadCompanyRules(supabase, companyId);

  const name = text(body.name, 160);
  if (name.length < 2) throw new ApiAuthError("Enter the visitor's full name.", 400);

  const typedPhone = rules.askPhone ? text(body.phone, 32) : "";
  const phone = typedPhone ? normalizeKenyanPhone(typedPhone) : null;
  if (rules.askPhone && !phone) throw new ApiAuthError("Phone number is required.", 400);
  if (phone && !isValidPhone(phone)) throw new ApiAuthError("Enter a valid phone number.", 400);

  const idNumber = rules.askId ? text(body.idNumber, 64) || null : null;
  if (rules.askId && !idNumber) throw new ApiAuthError("ID number is required.", 400);
  const vehicleReg = rules.askVehicle
    ? text(body.vehicleReg, 32).toUpperCase().replace(/\s+/g, "") || null
    : null;

  const hostId = rules.askHost ? body.hostId || null : null;
  if (rules.askHost && !hostId) throw new ApiAuthError("Choose a host.", 400);
  const gateId = body.gateId || null;
  if (rules.requirePhoto && !body.photoKey) {
    throw new ApiAuthError("A security photo is required by building management.", 400);
  }

  // Every check must pass before anything is saved or sent.
  const [host, photoKey, flags] = await Promise.all([
    requireHost(supabase, companyId, hostId),
    requirePhotoKey(supabase, companyId, body.photoKey),
    findRedFlags(supabase, companyId, { name, phone, idNumber, vehicleReg }),
    assertBelongsToCompany(supabase, "gates", gateId, companyId, "Gate"),
  ]);
  if (blocksEntry(flags)) {
    await logAudit(supabase, {
      company_id: companyId,
      actor_id: actor?.userId,
      actor_role: actor?.role ?? "visitor",
      action: "VISITOR_REFUSED_RESTRICTED",
      resource_type: "red_flag",
      resource_id: flags[0].id,
    });
    throw new ApiAuthError(restrictedMessage(flags, actor), 403);
  }

  const documentType = text(body.documentType, 32);
  const { data: visitor, error } = await supabase
    .from("visitors")
    .insert({
      company_id: companyId,
      name,
      document_type: idNumber && DOCUMENT_TYPES.includes(documentType) ? documentType : null,
      host_id: host?.id ?? null,
      host_name: host?.name ?? null,
      purpose: rules.askPurpose ? text(body.purpose, 500) || null : null,
      gate_id: gateId,
      photo_key: photoKey,
      custom_data: sealCustomData(customAnswers(body.customData, rules)),
      status: "pending",
      verification_method: "sms_otp",
      ...protectedColumns("phone", phone),
      ...protectedColumns("id_number", idNumber),
      ...protectedColumns("vehicle_reg", vehicleReg),
    })
    .select("id")
    .single();
  if (error) throw error;

  runAfterResponse("Registration follow-up", async () => {
    await logAudit(supabase, {
      company_id: companyId,
      actor_id: actor?.userId,
      actor_role: actor?.role ?? "visitor",
      action: "VISITOR_REGISTERED",
      resource_type: "visitor",
      resource_id: visitor.id,
    });
    if (host?.email) await notifyHost(supabase, companyId, visitor.id, actor);
  });
  return { id: visitor.id, status: "pending" };
}

/** Emails the visit's host. Recipients and content come only from the database. */
export async function notifyHost(
  supabase: SupabaseClient,
  companyId: string,
  visitorId: string,
  actor: Actor
): Promise<boolean> {
  const { data, error } = await supabase
    .from("visitors")
    .select("id, name, purpose, phone_encrypted, host:hosts(id, name, email), company:companies(name)")
    .eq("id", visitorId)
    .eq("company_id", companyId)
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new ApiAuthError("Visitor not found.", 404);

  const host = data.host as unknown as { id: string; name: string; email: string | null } | null;
  const company = data.company as unknown as { name: string } | null;
  if (!host?.email) return false;

  const appUrl = process.env.NEXT_PUBLIC_APP_URL?.replace(/\/+$/, "");
  if (!appUrl) {
    console.error("NEXT_PUBLIC_APP_URL is not set; the host email was not sent.");
    return false;
  }

  const result = await sendHostArrivalEmail({
    to: host.email,
    hostName: host.name,
    visitorName: data.name,
    visitorPhone: decryptField(data.phone_encrypted || "") || null,
    companyName: company?.name ?? "",
    purpose: data.purpose,
    confirmLink: `${appUrl}/${companyId}/host-confirm`,
  });
  await logAudit(supabase, {
    company_id: companyId,
    actor_id: actor?.userId,
    actor_role: actor?.role ?? "visitor",
    action: result.success ? "HOST_NOTIFIED" : "HOST_NOTIFICATION_FAILED",
    resource_type: "visitor",
    resource_id: visitorId,
    metadata: { host_id: host.id, channel: "email" },
  });
  return result.success;
}

type StoredVisitor = {
  id: string;
  name: string;
  status: string;
  gate_id: string | null;
  checked_in_at: string | null;
  photo_key: string | null;
  host_id: string | null;
  host_name: string | null;
  phone_encrypted: string | null;
  vehicle_reg_encrypted: string | null;
  phone_hash: string | null;
  id_number_hash: string | null;
  vehicle_reg_hash: string | null;
};

async function loadVisitor(
  supabase: SupabaseClient,
  companyId: string,
  visitorId: string
): Promise<StoredVisitor> {
  const { data, error } = await supabase
    .from("visitors")
    .select(
      "id, name, status, gate_id, checked_in_at, photo_key, host_id, host_name, phone_encrypted, vehicle_reg_encrypted, phone_hash, id_number_hash, vehicle_reg_hash"
    )
    .eq("id", visitorId)
    .eq("company_id", companyId)
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new ApiAuthError("Visitor not found.", 404);
  return data as StoredVisitor;
}

function assertAwaitingEntry(visitor: StoredVisitor): void {
  if (visitor.status !== "pending") {
    throw new ApiAuthError("This visitor is not waiting for entry.", 409);
  }
}

/** True when the visitor's phone can receive our SMS codes. */
export function canReceiveSms(phone: string): boolean {
  return Boolean(phone) && isValidKenyanPhone(phone);
}

/**
 * Texts a new code to a visitor who has passed the restriction check. Nothing but
 * the send limits and saving the code comes before the SMS.
 */
async function textEntryCode(
  supabase: SupabaseClient,
  companyId: string,
  visitorId: string,
  phone: string,
  actor: NonNullable<Actor>
): Promise<{ expiresAt: string }> {
  const limits = await Promise.all([
    distributedRateLimit(`visitor-code-phone:${hashField(normalizeKenyanPhone(phone))}`, 3, 5 * 60_000),
    distributedRateLimit(`visitor-code-company:${companyId}`, 30, 60_000),
  ]);
  if (limits.some((limit) => !limit.allowed)) {
    throw new ApiAuthError("Too many codes were sent. Wait a few minutes and try again.", 429);
  }

  const expiresAt = new Date(Date.now() + SMS_CODE_TTL_MS);
  const code = await issueVisitorCode(supabase, {
    companyId,
    visitorId,
    purpose: "sms",
    expiresAt,
  });
  // Plain GSM-7 characters and under 160 of them, so it goes out as one SMS.
  await sendSms(
    phone,
    `Matteh VMS: Your entry code is ${code}. Expires in ${SMS_CODE_TTL_MS / 60_000} min. Keep it for check-out.`
  );

  runAfterResponse("Code audit", () =>
    logAudit(supabase, {
      company_id: companyId,
      actor_id: actor.userId,
      actor_role: actor.role,
      action: "VISITOR_CODE_SENT",
      resource_type: "visitor",
      resource_id: visitorId,
    })
  );
  return { expiresAt: expiresAt.toISOString() };
}

/** Sends a code, or a new one that replaces it, to the phone on the visitor's record. */
export async function sendVisitorCode(
  supabase: SupabaseClient,
  companyId: string,
  visitorId: string,
  actor: NonNullable<Actor>
): Promise<{ phoneLast4: string; expiresAt: string }> {
  const [visitor, lastSentAt] = await Promise.all([
    loadVisitor(supabase, companyId, visitorId),
    lastSmsCodeAt(supabase, companyId, visitorId),
  ]);
  assertAwaitingEntry(visitor);

  const phone = decryptField(visitor.phone_encrypted || "");
  if (!canReceiveSms(phone)) {
    throw new ApiAuthError("This visitor has no phone number that can receive SMS codes.", 400);
  }

  const wait = lastSentAt === null ? 0 : lastSentAt + RESEND_COOLDOWN_SECONDS * 1000 - Date.now();
  if (wait > 0) {
    throw new ApiAuthError(
      `A code was just sent. Try again in ${Math.ceil(wait / 1000)} seconds.`,
      429,
      "code_recently_sent"
    );
  }

  await assertNotRestricted(supabase, companyId, visitor, actor);
  const sent = await textEntryCode(supabase, companyId, visitorId, phone, actor);
  return { phoneLast4: last4(phone), ...sent };
}

/** Refuses a stored visitor who is on the restriction list, or cannot be checked. */
async function assertNotRestricted(
  supabase: SupabaseClient,
  companyId: string,
  visitor: StoredVisitor,
  actor: Actor
): Promise<void> {
  const flags = await queryRedFlags(supabase, companyId, {
    phones: visitor.phone_hash ? [visitor.phone_hash] : [],
    ids: visitor.id_number_hash ? [visitor.id_number_hash] : [],
    vehicles: visitor.vehicle_reg_hash ? [visitor.vehicle_reg_hash] : [],
    name: visitor.name,
  });
  if (blocksEntry(flags)) throw new ApiAuthError(restrictedMessage(flags, actor), 403);
}

/**
 * What the building requires and this visitor has not given. Registration asks for
 * all of it, so this is for rules that changed while the visitor was waiting.
 */
function missingDetails(visitor: StoredVisitor, rules: CompanyRules): MissingDetail[] {
  const missing: MissingDetail[] = [];
  if (rules.askId && !visitor.id_number_hash) missing.push("idNumber");
  if (rules.requirePhoto && !visitor.photo_key) missing.push("photo");
  // host_name stays when a host is removed from the list.
  if (rules.askHost && !visitor.host_id && !visitor.host_name) missing.push("host");
  return missing;
}

/**
 * The guard adds what a visitor has not given yet. Only missing details are
 * written; correcting one is a data-subject request. The restriction list is checked
 * again with the new ID number before anything is saved.
 */
export async function completeVisitorDetails(
  supabase: SupabaseClient,
  companyId: string,
  visitorId: string,
  body: Record<string, unknown>,
  actor: NonNullable<Actor>
): Promise<void> {
  const [visitor, rules] = await Promise.all([
    loadVisitor(supabase, companyId, visitorId),
    loadCompanyRules(supabase, companyId),
  ]);
  assertAwaitingEntry(visitor);

  const missing = missingDetails(visitor, rules);
  if (missing.length === 0) return;

  const idNumber = missing.includes("idNumber") ? text(body.idNumber, 64) : "";
  if (missing.includes("idNumber") && !idNumber) {
    throw new ApiAuthError("ID number is required.", 400);
  }
  if (missing.includes("photo") && !body.photoKey) {
    throw new ApiAuthError("A security photo is required by building management.", 400);
  }
  if (missing.includes("host") && !body.hostId) throw new ApiAuthError("Choose a host.", 400);

  const [host, photoKey, flags] = await Promise.all([
    missing.includes("host") ? requireHost(supabase, companyId, body.hostId) : null,
    missing.includes("photo") ? requirePhotoKey(supabase, companyId, body.photoKey) : null,
    findRedFlags(supabase, companyId, {
      name: visitor.name,
      phone: decryptField(visitor.phone_encrypted || ""),
      idNumber,
      vehicleReg: decryptField(visitor.vehicle_reg_encrypted || ""),
    }),
  ]);
  if (blocksEntry(flags)) {
    await logAudit(supabase, {
      company_id: companyId,
      actor_id: actor.userId,
      actor_role: actor.role,
      action: "VISITOR_REFUSED_RESTRICTED",
      resource_type: "red_flag",
      resource_id: flags[0].id,
    });
    throw new ApiAuthError(restrictedMessage(flags, actor), 403);
  }

  const documentType = text(body.documentType, 32);
  const { data: updated, error } = await supabase
    .from("visitors")
    .update({
      ...(idNumber
        ? {
            ...protectedColumns("id_number", idNumber),
            document_type: DOCUMENT_TYPES.includes(documentType) ? documentType : null,
          }
        : {}),
      ...(photoKey ? { photo_key: photoKey } : {}),
      ...(host ? { host_id: host.id, host_name: host.name } : {}),
    })
    .eq("id", visitorId)
    .eq("company_id", companyId)
    .eq("status", "pending")
    .select("id");
  if (error) throw error;
  if (!updated?.length) throw new ApiAuthError("This visitor is not waiting for entry.", 409);

  await logAudit(supabase, {
    company_id: companyId,
    actor_id: actor.userId,
    actor_role: actor.role,
    action: "VISITOR_DETAILS_COMPLETED",
    resource_type: "visitor",
    resource_id: visitorId,
    metadata: { fields: missing },
  });
}

export type EntryProof =
  | { kind: "code"; code: unknown }
  | { kind: "in_person" };

/**
 * Lets a visitor in on a code. A visitor whose phone cannot
 * receive codes may be confirmed in person by the guard. The audit row says which.
 * Nobody enters while a detail the building requires is missing.
 */
export async function checkInVisitor(
  supabase: SupabaseClient,
  companyId: string,
  visitorId: string,
  proof: EntryProof,
  actor: NonNullable<Actor> & { gateId: string | null }
): Promise<void> {
  const [visitor, rules] = await Promise.all([
    loadVisitor(supabase, companyId, visitorId),
    loadCompanyRules(supabase, companyId),
  ]);
  assertAwaitingEntry(visitor);

  await assertNotRestricted(supabase, companyId, visitor, actor);

  // Before the code is checked, so that a correct code is not used up.
  const missing = missingDetails(visitor, rules);
  if (missing.length > 0) {
    throw new ApiAuthError(
      "Some details this building requires are missing. Add them to let the visitor in.",
      409,
      "details_required",
      { visitorId, missing }
    );
  }

  if (proof.kind === "in_person") {
    if (canReceiveSms(decryptField(visitor.phone_encrypted || ""))) {
      throw new ApiAuthError("This visitor must enter a code.", 400);
    }
  } else {
    const code = cleanVisitorCode(proof.code);
    if (!code) throw new ApiAuthError("Enter the 6-digit code.", 400);
    const check = await verifyVisitorCode(supabase, { companyId, visitorId, code });
    if (!check.ok) throw new ApiAuthError(check.error, 400);
  }

  const now = new Date().toISOString();
  const { data: updated, error } = await supabase
    .from("visitors")
    .update({
      status: "checked_in",
      checked_in_at: now,
      check_in_time: now,
      gate_id: visitor.gate_id ?? actor.gateId,
    })
    .eq("id", visitorId)
    .eq("company_id", companyId)
    .eq("status", "pending")
    .select("id");
  if (error) throw error;
  if (!updated?.length) throw new ApiAuthError("This visitor is not waiting for entry.", 409);

  await logAudit(supabase, {
    company_id: companyId,
    actor_id: actor.userId,
    actor_role: actor.role,
    action: "VISITOR_CHECKED_IN",
    resource_type: "visitor",
    resource_id: visitorId,
    metadata: { verified_by: proof.kind },
  });
}

export async function checkOutVisitor(
  supabase: SupabaseClient,
  companyId: string,
  visitorId: string,
  actor: Actor
): Promise<void> {
  const { data, error } = await supabase
    .from("visitors")
    .update({ status: "checked_out", checked_out_at: new Date().toISOString() })
    .eq("id", visitorId)
    .eq("company_id", companyId)
    .eq("status", "checked_in")
    .select("id");
  if (error) throw error;
  if (!data?.length) throw new ApiAuthError("This visitor is not checked in.", 409);

  await deleteVisitorCodes(supabase, visitorId);
  await logAudit(supabase, {
    company_id: companyId,
    actor_id: actor?.userId,
    actor_role: actor?.role ?? "visitor",
    action: "VISITOR_CHECKED_OUT",
    resource_type: "visitor",
    resource_id: visitorId,
  });
}

/**
 * Deletes a registration that never led to entry. A completed visit is part of
 * the security log and the bill; it can only be erased as a data-subject request.
 */
export async function deleteUnusedVisitor(
  supabase: SupabaseClient,
  companyId: string,
  visitorId: string,
  actor: NonNullable<Actor>
): Promise<void> {
  const visitor = await loadVisitor(supabase, companyId, visitorId);
  const { data, error } = await supabase
    .from("visitors")
    .delete()
    .eq("id", visitorId)
    .eq("company_id", companyId)
    .is("checked_in_at", null)
    .select("id");
  if (error) throw error;
  if (!data?.length) {
    throw new ApiAuthError("A visitor who has entered the building cannot be deleted.", 409);
  }

  await logAudit(supabase, {
    company_id: companyId,
    actor_id: actor.userId,
    actor_role: actor.role,
    action: "VISITOR_DELETED",
    resource_type: "visitor",
    resource_id: visitorId,
  });
  // The nightly cleanup removes the file if storage is unavailable now.
  await deletePhotos([visitor.photo_key]).catch((storageError: unknown) => {
    console.error("Photo of a deleted visitor was not removed yet:", storageError);
  });
}
