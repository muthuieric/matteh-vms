import { NextResponse } from "next/server";
import { ApiAuthError, apiErrorResponse } from "@/lib/api-auth";
import { requireAudit } from "@/lib/audit-log";
import { clampText, isValidPhone, normalizeKenyanPhone } from "@/lib/validation";
import { openCustomData, sealCustomData } from "@/lib/crypto-fields";
import { requireDataSubjectVisit } from "@/lib/visitors/data-subject";
import { protectedColumns } from "@/lib/visitors/service";

type VisitContext = Awaited<ReturnType<typeof requireDataSubjectVisit>>;

/** Applies { fieldId: "answer" } to the stored answers. An empty answer or null removes it. */
async function correctAnswers(
  { supabaseAdmin, visit }: VisitContext,
  sent: unknown
): Promise<Record<string, string>> {
  if (!sent || typeof sent !== "object" || Array.isArray(sent)) {
    throw new ApiAuthError("customData must be an object of field ids and answers.", 400);
  }
  const answers = openCustomData(visit.custom_data);
  if (!answers) throw new ApiAuthError("The stored answers could not be decrypted.", 409);

  const { data: company, error } = await supabaseAdmin
    .from("companies")
    .select("custom_fields")
    .eq("id", visit.company_id)
    .single();
  if (error) throw error;
  const fields = (Array.isArray(company.custom_fields) ? company.custom_fields : []) as {
    id?: unknown;
  }[];
  // An answer to a question that was deleted since can still be corrected.
  const known = new Set([...Object.keys(answers), ...fields.map((field) => String(field.id))]);

  const corrected = new Map(Object.entries(answers));
  for (const [id, value] of Object.entries(sent)) {
    if (!known.has(id)) throw new ApiAuthError("customData names an unknown field.", 400);
    if (value !== null && typeof value !== "string") {
      throw new ApiAuthError("Each answer in customData must be text.", 400);
    }
    const answer = clampText((value ?? "").trim(), 500);
    if (answer) corrected.set(id, answer);
    else corrected.delete(id);
  }
  return Object.fromEntries(corrected);
}

/** Corrects a visitor's details. Fields that are not sent stay as they are. */
export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    const context = await requireDataSubjectVisit(request, body?.visitorId);
    const { ctx, supabaseAdmin, visit } = context;
    if (visit.anonymized) throw new ApiAuthError("This visitor's data was erased.", 409);

    const sent = (field: string, max: number): string | undefined => {
      const value = body?.[field];
      if (value === undefined) return undefined;
      if (value !== null && typeof value !== "string") {
        throw new ApiAuthError(`${field} must be text.`, 400);
      }
      return clampText((value ?? "").trim(), max);
    };

    const changes: Record<string, unknown> = {};
    const name = sent("name", 160);
    if (name !== undefined) {
      if (name.length < 2) throw new ApiAuthError("Enter the visitor's full name.", 400);
      changes.name = name;
    }
    const purpose = sent("purpose", 500);
    if (purpose !== undefined) changes.purpose = purpose || null;
    const phone = sent("phone", 32);
    if (phone !== undefined) {
      const normalized = phone ? normalizeKenyanPhone(phone) : null;
      if (normalized && !isValidPhone(normalized)) {
        throw new ApiAuthError("Enter a valid phone number.", 400);
      }
      Object.assign(changes, protectedColumns("phone", normalized));
    }
    const idNumber = sent("idNumber", 64);
    if (idNumber !== undefined) Object.assign(changes, protectedColumns("id_number", idNumber || null));
    const vehicleReg = sent("vehicleReg", 32);
    if (vehicleReg !== undefined) {
      const compact = vehicleReg.toUpperCase().replace(/\s+/g, "");
      Object.assign(changes, protectedColumns("vehicle_reg", compact || null));
    }
    if (body?.customData !== undefined) {
      changes.custom_data = sealCustomData(await correctAnswers(context, body.customData));
    }
    if (Object.keys(changes).length === 0) throw new ApiAuthError("Nothing to correct.", 400);

    await requireAudit(supabaseAdmin, {
      company_id: visit.company_id,
      actor_id: ctx.userId,
      actor_role: ctx.role,
      action: "VISITOR_RECTIFIED",
      resource_type: "visitor",
      resource_id: visit.id,
      metadata: {
        fields: ["name", "phone", "idNumber", "vehicleReg", "purpose", "customData"].filter(
          (field) => body?.[field] !== undefined
        ),
      },
    });
    const { data, error } = await supabaseAdmin
      .from("visitors")
      .update(changes)
      .eq("id", visit.id)
      .eq("anonymized", false)
      .select("id");
    if (error) throw error;
    if (!data.length) throw new ApiAuthError("This visitor's data was erased.", 409);
    return NextResponse.json({ success: true });
  } catch (error) {
    return apiErrorResponse(error, "The correction was not saved.");
  }
}
