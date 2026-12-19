import { NextResponse } from "next/server";
import {
  ApiAuthError,
  assertCompanyAccess,
  getBearerToken,
  requireRequestAuth,
} from "@/lib/api-auth";
import { decryptOrLegacy, hashField } from "@/lib/crypto-fields";
import { distributedRateLimit, getClientIp } from "@/lib/rate-limit";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { isUuid, normalizeKenyanPhone } from "@/lib/validation";

const SELECT_COLUMNS =
  "id, name, reason, action, expires_at, id_number, phone, vehicle_reg, id_number_encrypted, phone_encrypted, vehicle_reg_encrypted";

type FlagRow = {
  id: string;
  name: string;
  reason: string | null;
  action: string | null;
  expires_at: string | null;
  id_number: string | null;
  phone: string | null;
  vehicle_reg: string | null;
  id_number_encrypted: string | null;
  phone_encrypted: string | null;
  vehicle_reg_encrypted: string | null;
};

function phoneHashVariants(raw: string): string[] {
  const trimmed = raw.trim();
  if (!trimmed) return [];
  const normalized = normalizeKenyanPhone(trimmed);
  const variants = new Set([
    normalized,
    normalized.replace(/^\+/, ""),
    trimmed,
    trimmed.replace(/\D/g, ""),
    trimmed.replace(/^\+/, ""),
  ]);
  return [...variants].filter(Boolean).map((v) => hashField(v));
}

function idHashVariants(raw: string): string[] {
  const trimmed = raw.trim();
  if (!trimmed) return [];
  return [...new Set([trimmed, trimmed.replace(/\s+/g, "")])].map((v) => hashField(v));
}

function vehicleHashVariants(raw: string): string[] {
  const trimmed = raw.trim().toUpperCase();
  if (!trimmed) return [];
  return [...new Set([trimmed, trimmed.replace(/\s+/g, "")])].map((v) => hashField(v));
}

export async function POST(request: Request) {
  try {
    const ip = getClientIp(request);
    const rate = await distributedRateLimit(`redflags-check:${ip}`, 20, 60_000);
    if (!rate.allowed) {
      return NextResponse.json(
        { error: "Too many checks. Please slow down." },
        { status: 429 }
      );
    }

    const body = await request.json().catch(() => null);
    const companyId = typeof body?.companyId === "string" ? body.companyId : "";
    const phone = typeof body?.phone === "string" ? body.phone : "";
    const idNumber = typeof body?.idNumber === "string" ? body.idNumber : "";
    const vehicleReg = typeof body?.vehicleReg === "string" ? body.vehicleReg : "";

    if (!isUuid(companyId)) {
      return NextResponse.json({ error: "companyId is required" }, { status: 400 });
    }

    const supabaseAdmin = getSupabaseAdmin();
    const orConditions: string[] = [];

    for (const h of phoneHashVariants(phone)) orConditions.push(`phone_hash.eq.${h}`);
    for (const h of idHashVariants(idNumber)) orConditions.push(`id_number_hash.eq.${h}`);
    for (const h of vehicleHashVariants(vehicleReg))
      orConditions.push(`vehicle_reg_hash.eq.${h}`);

    if (orConditions.length === 0) {
      return NextResponse.json({ matched: false, flags: [], action: "deny_entry" });
    }

    // Staff callers send a Bearer token and get flag details (e.g. reason).
    // An invalid token is rejected outright; only a missing token falls
    // back to the minimal public response used by the self check-in gate.
    let isStaff = false;
    if (getBearerToken(request)) {
      const { ctx } = await requireRequestAuth(request);
      assertCompanyAccess(ctx, companyId);
      isStaff = true;
    }

    const { data, error } = await supabaseAdmin
      .from("red_flags")
      .select(SELECT_COLUMNS)
      .eq("company_id", companyId)
      .eq("is_active", true)
      .or(orConditions.join(","))
      .limit(10);

    if (error) throw error;

    const now = Date.now();
    const flags = ((data ?? []) as FlagRow[]).filter(
      (f) => !f.expires_at || new Date(f.expires_at).getTime() > now
    );

    const action = flags[0]?.action || "deny_entry";

    if (!isStaff) {
      return NextResponse.json({ matched: flags.length > 0, action });
    }

    return NextResponse.json({
      matched: flags.length > 0,
      action,
      flags: flags.map((f) => ({
        id: f.id,
        name: f.name,
        reason: f.reason,
        action: f.action,
        expires_at: f.expires_at,
        id_number: decryptOrLegacy(f.id_number_encrypted, f.id_number),
        phone: decryptOrLegacy(f.phone_encrypted, f.phone),
        vehicle_reg: decryptOrLegacy(f.vehicle_reg_encrypted, f.vehicle_reg),
      })),
    });
  } catch (error) {
    if (error instanceof ApiAuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("Red flag check error:", error);
    return NextResponse.json({ error: "Check failed" }, { status: 500 });
  }
}
