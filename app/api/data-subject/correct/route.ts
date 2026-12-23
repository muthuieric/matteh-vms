import { NextResponse } from "next/server";
import { ApiAuthError, apiErrorResponse } from "@/lib/api-auth";
import { requireAudit } from "@/lib/audit-log";
import { clampText, isValidPhone, normalizeKenyanPhone } from "@/lib/validation";
import { requireDataSubjectVisit } from "@/lib/visitors/data-subject";
import { protectedColumns } from "@/lib/visitors/service";

/** Corrects a visitor's details. Fields that are not sent stay as they are. */
export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    const { ctx, supabaseAdmin, visit } = await requireDataSubjectVisit(request, body?.visitorId);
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
    if (Object.keys(changes).length === 0) throw new ApiAuthError("Nothing to correct.", 400);

    await requireAudit(supabaseAdmin, {
      company_id: visit.company_id,
      actor_id: ctx.userId,
      actor_role: ctx.role,
      action: "VISITOR_RECTIFIED",
      resource_type: "visitor",
      resource_id: visit.id,
      metadata: {
        fields: ["name", "phone", "idNumber", "vehicleReg", "purpose"].filter(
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
