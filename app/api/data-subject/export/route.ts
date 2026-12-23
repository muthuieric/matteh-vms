import { NextResponse } from "next/server";
import { ApiAuthError, apiErrorResponse } from "@/lib/api-auth";
import { requireAudit } from "@/lib/audit-log";
import { decryptField, openCustomData } from "@/lib/crypto-fields";
import { visitorPhotoUrl } from "@/lib/storage";
import { requireDataSubjectVisit } from "@/lib/visitors/data-subject";
import { queryRedFlags } from "@/lib/visitors/red-flags";

/**
 * Everything held about one visit, decrypted, for a data-subject access request.
 * The export is audited first; without an audit row there is no export.
 */
export async function GET(request: Request) {
  try {
    const { ctx, supabaseAdmin, visit } = await requireDataSubjectVisit(
      request,
      new URL(request.url).searchParams.get("visitorId")
    );
    // An export that silently leaves something out would be a wrong answer.
    const answers = openCustomData(visit.custom_data);
    if (!answers) throw new ApiAuthError("The visitor's answers could not be decrypted.", 500);
    await requireAudit(supabaseAdmin, {
      company_id: visit.company_id,
      actor_id: ctx.userId,
      actor_role: ctx.role,
      action: "VISITOR_DATA_EXPORTED",
      resource_type: "visitor",
      resource_id: visit.id,
    });

    // Hashes are hex, so they are safe inside a filter.
    const sameIdentifiers = [
      visit.phone_hash && `phone_hash.eq.${visit.phone_hash}`,
      visit.id_number_hash && `id_number_hash.eq.${visit.id_number_hash}`,
    ].filter(Boolean);
    const [reports, otherVisits, restrictions, photoUrl] = await Promise.all([
      supabaseAdmin
        .from("incident_reports")
        .select("id, incident_type, urgency, description, action_taken, admin_notes, status, created_at")
        .eq("visitor_id", visit.id),
      sameIdentifiers.length
        ? supabaseAdmin
            .from("visitors")
            .select("id, created_at")
            .eq("company_id", visit.company_id)
            .neq("id", visit.id)
            .or(sameIdentifiers.join(","))
            .limit(500)
        : null,
      queryRedFlags(supabaseAdmin, visit.company_id, {
        phones: visit.phone_hash ? [visit.phone_hash] : [],
        ids: visit.id_number_hash ? [visit.id_number_hash] : [],
        vehicles: visit.vehicle_reg_hash ? [visit.vehicle_reg_hash] : [],
        name: "",
      }),
      visitorPhotoUrl(visit.photo_key),
    ]);
    if (reports.error) throw reports.error;
    if (otherVisits?.error) throw otherVisits.error;

    return NextResponse.json(
      {
        exported_at: new Date().toISOString(),
        visit: {
          id: visit.id,
          name: visit.name,
          phone: decryptField(visit.phone_encrypted || "") || null,
          id_number: decryptField(visit.id_number_encrypted || "") || null,
          document_type: visit.document_type,
          vehicle_reg: decryptField(visit.vehicle_reg_encrypted || "") || null,
          purpose: visit.purpose,
          host_name: visit.host_name,
          answers: answers,
          status: visit.status,
          visit_date: visit.visit_date,
          registered_at: visit.created_at,
          checked_in_at: visit.checked_in_at,
          checked_out_at: visit.checked_out_at,
          deletion_date: visit.retention_delete_at,
          erased_at: visit.anonymized_at,
          photo_url: photoUrl,
        },
        incident_reports: reports.data,
        restrictions,
        // Same phone or ID number. Export each one after checking it is the same person.
        other_visits: otherVisits?.data ?? [],
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    return apiErrorResponse(error, "Export failed.");
  }
}
