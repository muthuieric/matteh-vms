import type { SupabaseClient } from "@supabase/supabase-js";
import { runAfterResponse } from "@/lib/after-response";
import { ApiAuthError, type AuthContext } from "@/lib/api-auth";
import { assertBelongsToCompany } from "@/lib/api-resources";
import { logAudit } from "@/lib/audit-log";
import { decryptField, encryptField, hashField, last4 } from "@/lib/crypto-fields";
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
import { createVisitorPassToken } from "@/lib/visitor-pass";
import {
  acceptCodeWithoutEntry,
  cleanVisitorCode,
  deleteVisitorCodes,
  issueVisitorCode,
  lastSmsCodeAt,
  SMS_CODE_TTL_MS,
  verifyVisitorCode,
} from "@/lib/visitors/codes";
import { loadCompanyRules, type CompanyRules } from "@/lib/visitors/company-rules";
import { kenyaDayEnd, kenyaDayStart, kenyaToday, parseVisitDate } from "@/lib/visitors/dates";
import { blocksEntry, findRedFlags, queryRedFlags, type RedFlagMatch } from "@/lib/visitors/red-flags";
import { RESEND_COOLDOWN_SECONDS } from "@/lib/visitors/types";

const DOCUMENT_TYPES = ["National ID", "Passport", "Driver's License"];
const RESTRICTED_MESSAGE = "Access is restricted by building security. Please speak to the guard.";

type Actor = Pick<AuthContext, "userId" | "role"> | null;

export type VisitorPass = { token: string; code: string };

export type CreatedVisitor = {
  id: string;
  status: "pending" | "pre_registered";
  pass: VisitorPass | null;
  /** Null when no code had to be texted. */
  codeSent: boolean | null;
};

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
  value: string | null
): Record<string, string | null> {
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
 * A failed restriction check throws, which refuses the visit. With textCode the
 * entry code is texted as soon as the visitor is saved; the host's email and the
 * audit row follow after the response.
 */
export async function createVisitor(
  supabase: SupabaseClient,
  companyId: string,
  body: Record<string, unknown>,
  actor: Actor,
  options: { issuePass: boolean; textCode?: boolean; preRegistration?: boolean }
): Promise<CreatedVisitor> {
  const rules = await loadCompanyRules(supabase, companyId);

  const visitDate = body.visitDate ? parseVisitDate(body.visitDate) : null;
  if ((body.visitDate || options.preRegistration) && !visitDate) {
    throw new ApiAuthError("Choose a visit date from today up to 90 days ahead.", 400);
  }

  const name = text(body.name, 160);
  if (name.length < 2) throw new ApiAuthError("Enter the visitor's full name.", 400);

  const typedPhone = rules.askPhone || visitDate ? text(body.phone, 32) : "";
  const phone = typedPhone ? normalizeKenyanPhone(typedPhone) : null;
  if (rules.askPhone && !phone) throw new ApiAuthError("Phone number is required.", 400);
  if (phone && !isValidPhone(phone)) throw new ApiAuthError("Enter a valid phone number.", 400);

  const idNumber = rules.askId ? text(body.idNumber, 64) || null : null;
  if (rules.askId && !idNumber && !visitDate) {
    throw new ApiAuthError("ID number is required.", 400);
  }
  const vehicleReg = rules.askVehicle
    ? text(body.vehicleReg, 32).toUpperCase().replace(/\s+/g, "") || null
    : null;

  const hostId = rules.askHost || visitDate ? body.hostId || null : null;
  if (rules.askHost && !hostId && !visitDate) throw new ApiAuthError("Choose a host.", 400);
  const gateId = body.gateId || null;
  if (rules.requirePhoto && !body.photoKey && !visitDate) {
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
  const status = visitDate ? "pre_registered" : "pending";
  const { data: visitor, error } = await supabase
    .from("visitors")
    .insert({
      company_id: companyId,
      name,
      document_type: idNumber && DOCUMENT_TYPES.includes(documentType) ? documentType : null,
      host_id: host?.id ?? null,
      host_name: host?.name ?? null,
      purpose: rules.askPurpose || visitDate ? text(body.purpose, 500) || null : null,
      gate_id: gateId,
      photo_key: photoKey,
      custom_data: customAnswers(body.customData, rules),
      status,
      visit_date: visitDate,
      verification_method: options.issuePass ? "qr_pass" : "sms_otp",
      ...protectedColumns("phone", phone),
      ...protectedColumns("id_number", idNumber),
      ...protectedColumns("vehicle_reg", vehicleReg),
    })
    .select("id")
    .single();
  if (error) throw error;

  let pass: VisitorPass | null = null;
  if (options.issuePass) {
    const expiresAt = kenyaDayEnd(visitDate ?? kenyaToday());
    // Late-evening visitors keep a working pass past midnight.
    const minimum = new Date(Date.now() + 12 * 60 * 60 * 1000);
    const validUntil = expiresAt > minimum ? expiresAt : minimum;
    pass = {
      code: await issueVisitorCode(supabase, {
        companyId,
        visitorId: visitor.id,
        purpose: "pass",
        expiresAt: validUntil,
      }),
      token: createVisitorPassToken(visitor.id, validUntil),
    };
  }

  let codeSent: boolean | null = null;
  if (options.textCode && actor && status === "pending" && phone && canReceiveSms(phone)) {
    // The visitor is saved, so a failed SMS must not make the guard register them twice.
    codeSent = await textEntryCode(supabase, companyId, visitor.id, phone, actor).then(
      () => true,
      (smsError: unknown) => {
        console.error(
          "Entry code was not sent on registration:",
          smsError instanceof Error ? smsError.message : smsError
        );
        return false;
      }
    );
  }

  runAfterResponse("Registration follow-up", async () => {
    await logAudit(supabase, {
      company_id: companyId,
      actor_id: actor?.userId,
      actor_role: actor?.role ?? "visitor",
      action: visitDate ? "VISITOR_PRE_REGISTERED" : "VISITOR_REGISTERED",
      resource_type: "visitor",
      resource_id: visitor.id,
    });
    if (status === "pending" && host?.email) {
      await notifyHost(supabase, companyId, visitor.id, actor);
    }
  });
  return { id: visitor.id, status, pass, codeSent };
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
  visit_date: string | null;
  checked_in_at: string | null;
  photo_key: string | null;
  phone_encrypted: string | null;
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
      "id, name, status, gate_id, visit_date, checked_in_at, photo_key, phone_encrypted, phone_hash, id_number_hash, vehicle_reg_hash"
    )
    .eq("id", visitorId)
    .eq("company_id", companyId)
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new ApiAuthError("Visitor not found.", 404);
  return data as StoredVisitor;
}

function assertAwaitingEntry(visitor: StoredVisitor): void {
  if (visitor.status !== "pending" && visitor.status !== "pre_registered") {
    throw new ApiAuthError("This visitor is not waiting for entry.", 409);
  }
  if (visitor.visit_date && visitor.visit_date !== kenyaToday()) {
    throw new ApiAuthError(`This visit is booked for ${visitor.visit_date}.`, 409);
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
      429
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

export type EntryProof =
  | { kind: "code"; code: unknown }
  /** The caller has verified the signature of the visitor's pass. */
  | { kind: "pass" }
  | { kind: "in_person" };

/**
 * Lets a visitor in on a code or a signed pass. A visitor whose phone cannot
 * receive codes may be confirmed in person by the guard. The audit row says which.
 */
export async function checkInVisitor(
  supabase: SupabaseClient,
  companyId: string,
  visitorId: string,
  proof: EntryProof,
  actor: NonNullable<Actor> & { gateId: string | null }
): Promise<void> {
  const visitor = await loadVisitor(supabase, companyId, visitorId);
  assertAwaitingEntry(visitor);

  await assertNotRestricted(supabase, companyId, visitor, actor);

  if (proof.kind === "in_person") {
    if (canReceiveSms(decryptField(visitor.phone_encrypted || ""))) {
      throw new ApiAuthError("This visitor must enter a code.", 400);
    }
  } else if (proof.kind === "pass") {
    await acceptCodeWithoutEntry(supabase, companyId, visitorId);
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
    .in("status", ["pending", "pre_registered"])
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

/** Closes visits left open on earlier days. */
export async function closeStaleVisits(supabase: SupabaseClient, companyId?: string): Promise<number> {
  const today = kenyaDayStart().toISOString();
  const closed = { status: "auto_checked_out", checked_out_at: new Date().toISOString() };
  const stale = () => {
    const query = supabase.from("visitors").update(closed);
    return companyId ? query.eq("company_id", companyId) : query;
  };

  const results = await Promise.all([
    stale().eq("status", "checked_in").lt("checked_in_at", today).select("id"),
    stale().eq("status", "pending").lt("created_at", today).select("id"),
    stale().eq("status", "pre_registered").lt("visit_date", kenyaToday()).select("id"),
  ]);
  let count = 0;
  for (const { data, error } of results) {
    if (error) throw error;
    count += data?.length ?? 0;
  }
  return count;
}
