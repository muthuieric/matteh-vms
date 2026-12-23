import { NextResponse } from "next/server";
import { ApiAuthError, apiErrorResponse, requireRequestAuth } from "@/lib/api-auth";
import { requireAudit } from "@/lib/audit-log";
import { clampText } from "@/lib/validation";
import { isSensitiveLabel, SENSITIVE_LABEL_MESSAGE } from "@/lib/visitors/sensitive-labels";

const RULES = ["require_photo", "ask_host", "ask_purpose", "ask_vehicle"] as const;
const MAX_FIELDS = 20;

type StoredField = { id?: unknown; label?: unknown; active?: unknown };

/**
 * A sensitive question saved before this check may stay or be switched off, so that the
 * other questions can still be changed. It cannot be added, renamed or switched on.
 */
function readCustomFields(value: unknown, stored: StoredField[]) {
  if (!Array.isArray(value) || value.length > MAX_FIELDS) {
    throw new ApiAuthError(`Use at most ${MAX_FIELDS} custom fields.`, 400);
  }
  const fields = value.map((field) => ({
    id: typeof field?.id === "string" ? field.id.trim() : "",
    label: typeof field?.label === "string" ? clampText(field.label.trim(), 80) : "",
    active: field?.active === true,
  }));
  if (
    fields.some((field) => !/^[\w-]{1,64}$/.test(field.id) || !field.label) ||
    new Set(fields.map((field) => field.id)).size !== fields.length
  ) {
    throw new ApiAuthError("A custom field is not valid.", 400);
  }
  const alreadyAsked = (field: { id: string; label: string }) =>
    stored.some(
      (old) => String(old.id) === field.id && old.label === field.label && old.active === true
    );
  const unchangedOff = (field: { id: string; label: string; active: boolean }) =>
    !field.active && stored.some((old) => String(old.id) === field.id && old.label === field.label);
  if (
    fields.some(
      (field) => isSensitiveLabel(field.label) && !alreadyAsked(field) && !unchangedOff(field)
    )
  ) {
    throw new ApiAuthError(SENSITIVE_LABEL_MESSAGE, 400);
  }
  return fields;
}

/** Changes what the visitor form asks for. Only the rules that are sent change. */
export async function PATCH(request: Request) {
  try {
    const { ctx, supabaseAdmin } = await requireRequestAuth(request, {
      allowSoftLockedAdmin: true,
      roles: ["company_admin"],
      requireCompany: true,
    });
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;

    const changes: Record<string, unknown> = {};
    for (const rule of RULES) {
      if (typeof body?.[rule] === "boolean") changes[rule] = body[rule];
    }
    if (body?.custom_fields !== undefined) {
      const { data: company, error: companyError } = await supabaseAdmin
        .from("companies")
        .select("custom_fields")
        .eq("id", ctx.companyId!)
        .single();
      if (companyError) throw companyError;
      changes.custom_fields = readCustomFields(
        body.custom_fields,
        Array.isArray(company.custom_fields) ? company.custom_fields : []
      );
    }
    if (Object.keys(changes).length === 0) throw new ApiAuthError("Nothing to change.", 400);

    await requireAudit(supabaseAdmin, {
      company_id: ctx.companyId,
      actor_id: ctx.userId,
      actor_role: ctx.role,
      action: "COMPANY_RULES_UPDATED",
      resource_type: "company",
      resource_id: ctx.companyId,
      metadata: { rules: Object.keys(changes) },
    });
    const { error } = await supabaseAdmin
      .from("companies")
      .update({ ...changes, updated_at: new Date().toISOString() })
      .eq("id", ctx.companyId!);
    if (error) throw error;
    return NextResponse.json({ success: true });
  } catch (error) {
    return apiErrorResponse(error, "The rules were not saved.");
  }
}
