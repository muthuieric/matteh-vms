import { NextResponse } from "next/server";
import {
  apiErrorResponse,
  assertCompanyAccess,
  isSuperAdmin,
  requireRequestAuth,
} from "@/lib/api-auth";
import { assertResourceCompanyAccess } from "@/lib/api-resources";
import { logAudit } from "@/lib/audit-log";
import { decryptOrLegacy, encryptField, hashField } from "@/lib/crypto-fields";
import { isUuid, normalizeKenyanPhone, clampText } from "@/lib/validation";

const LIST_COLUMNS =
  "id, company_id, name, reason, action, is_active, review_at, expires_at, created_at, id_number, phone, vehicle_reg, id_number_encrypted, phone_encrypted, vehicle_reg_encrypted";

const RED_FLAG_ACTIONS = ["deny_entry", "require_approval", "flag_only"];

type RedFlagRow = {
  id: string;
  company_id: string;
  name: string;
  reason: string | null;
  action: string | null;
  is_active: boolean | null;
  review_at: string | null;
  expires_at: string | null;
  created_at: string | null;
  id_number: string | null;
  phone: string | null;
  vehicle_reg: string | null;
  id_number_encrypted: string | null;
  phone_encrypted: string | null;
  vehicle_reg_encrypted: string | null;
};

function toApiFlag(row: RedFlagRow) {
  return {
    id: row.id,
    company_id: row.company_id,
    name: row.name,
    reason: row.reason,
    action: row.action,
    is_active: row.is_active,
    review_at: row.review_at,
    expires_at: row.expires_at,
    created_at: row.created_at,
    id_number: decryptOrLegacy(row.id_number_encrypted, row.id_number),
    phone: decryptOrLegacy(row.phone_encrypted, row.phone),
    vehicle_reg: decryptOrLegacy(row.vehicle_reg_encrypted, row.vehicle_reg),
  };
}

function normalizedPhoneForHash(phone: string): string {
  const trimmed = phone.trim();
  return trimmed ? normalizeKenyanPhone(trimmed) : trimmed;
}

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => null);
    const name = typeof body?.name === "string" ? clampText(body.name.trim(), 160) : "";
    const idNumber = typeof body?.id_number === "string" ? body.id_number.trim() : "";
    const phoneRaw = typeof body?.phone === "string" ? body.phone.trim() : "";
    const phone = phoneRaw ? normalizedPhoneForHash(phoneRaw) : "";
    const vehicleReg = typeof body?.vehicle_reg === "string" ? body.vehicle_reg.trim() : "";
    const reason = typeof body?.reason === "string" ? clampText(body.reason.trim(), 500) : "";
    const requestedCompanyId =
      typeof body?.company_id === "string" ? body.company_id : "";

    if (!name) {
      return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
    }
    const action = body?.action ?? "deny_entry";
    if (!RED_FLAG_ACTIONS.includes(action)) {
      return NextResponse.json({ error: "Invalid action" }, { status: 400 });
    }
    if (requestedCompanyId && !isUuid(requestedCompanyId)) {
      return NextResponse.json({ error: "Invalid company_id" }, { status: 400 });
    }

    const { ctx, supabaseAdmin } = await requireRequestAuth(request, {
      roles: ["company_admin", "super_admin"],
      requireCompany: true,
    });
    if (requestedCompanyId) assertCompanyAccess(ctx, requestedCompanyId);
    const companyId = isSuperAdmin(ctx) ? requestedCompanyId : ctx.companyId;
    if (!companyId) {
      return NextResponse.json({ error: "Company context required" }, { status: 403 });
    }

    const { data, error } = await supabaseAdmin
      .from("red_flags")
      .insert([
        {
          company_id: companyId,
          name,
          // Plaintext columns are kept only for backward compatibility with
          // rows created before field encryption; encrypted + hashed copies
          // below are the canonical values used by checks and reads.
          id_number: idNumber || null,
          phone: phone || null,
          vehicle_reg: vehicleReg || null,
          reason: reason || null,
          action,
          review_at: typeof body?.review_at === "string" ? body.review_at : null,
          expires_at: typeof body?.expires_at === "string" ? body.expires_at : null,
          is_active: true,
          id_number_encrypted: idNumber ? encryptField(idNumber) : null,
          phone_encrypted: phone ? encryptField(phone) : null,
          vehicle_reg_encrypted: vehicleReg ? encryptField(vehicleReg) : null,
          id_number_hash: idNumber ? hashField(idNumber) : null,
          phone_hash: phone ? hashField(phone) : null,
          vehicle_reg_hash: vehicleReg ? hashField(vehicleReg) : null,
        },
      ])
      .select(LIST_COLUMNS)
      .single();

    if (error) throw error;

    await logAudit(supabaseAdmin, {
      company_id: companyId,
      actor_id: ctx.userId,
      actor_role: ctx.role,
      action: "RED_FLAG_CREATED",
      resource_type: "red_flag",
      resource_id: data.id,
    });

    return NextResponse.json({ data: toApiFlag(data as RedFlagRow) });
  } catch (error) {
    return apiErrorResponse(error, "Failed to create red flag");
  }
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const requestedCompanyId = searchParams.get("company_id") || "";

    const { ctx, supabaseAdmin } = await requireRequestAuth(request, {
      roles: ["company_admin", "super_admin"],
      requireCompany: true,
    });
    if (requestedCompanyId) {
      if (!isUuid(requestedCompanyId)) {
        return NextResponse.json({ error: "Invalid company_id" }, { status: 400 });
      }
      assertCompanyAccess(ctx, requestedCompanyId);
    }
    const companyId = isSuperAdmin(ctx) ? requestedCompanyId || ctx.companyId : ctx.companyId;
    if (!companyId) {
      return NextResponse.json({ error: "Company context required" }, { status: 403 });
    }

    const activeOnly = searchParams.get("active") === "true";

    let query = supabaseAdmin
      .from("red_flags")
      .select(LIST_COLUMNS)
      .eq("company_id", companyId)
      .order("created_at", { ascending: false })
      .limit(1000);

    if (activeOnly) {
      query = query.eq("is_active", true);
    }

    const { data, error } = await query;
    if (error) throw error;

    return NextResponse.json({ data: (data ?? []).map((row) => toApiFlag(row as RedFlagRow)) });
  } catch (error) {
    return apiErrorResponse(error, "Failed to load red flags");
  }
}

export async function DELETE(request: Request) {
  try {
    const id = new URL(request.url).searchParams.get("id");
    if (!id || !isUuid(id)) {
      return NextResponse.json({ error: "Missing or invalid red flag id" }, { status: 400 });
    }

    const { ctx, supabaseAdmin } = await requireRequestAuth(request, {
      roles: ["company_admin", "super_admin"],
      requireCompany: true,
    });
    const companyId = await assertResourceCompanyAccess(supabaseAdmin, ctx, "red_flags", id);

    const { error } = await supabaseAdmin.from("red_flags").delete().eq("id", id);
    if (error) throw error;

    await logAudit(supabaseAdmin, {
      company_id: companyId,
      actor_id: ctx.userId,
      actor_role: ctx.role,
      action: "RED_FLAG_DELETED",
      resource_type: "red_flag",
      resource_id: id,
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    return apiErrorResponse(error, "Failed to delete red flag");
  }
}
