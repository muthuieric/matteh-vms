import { NextResponse } from "next/server";
import {
  requireRequestAuth,
  assertCompanyAccess,
  apiErrorResponse,
} from "@/lib/api-auth";
import { assertBelongsToCompany } from "@/lib/api-resources";
import { logAudit } from "@/lib/audit-log";
import { decryptField } from "@/lib/crypto-fields";
import { isUuid } from "@/lib/validation";

const ALLOWED_TYPES = [
  "visitor_related",
  "gate_issue",
  "restricted_attempt",
  "suspicious_activity",
  "property_issue",
  "emergency",
  "other",
];

const ALLOWED_URGENCY = ["low", "normal", "high", "critical"];
const ALLOWED_STATUS = ["pending_review", "reviewed", "dismissed", "linked_to_restriction"];

const VISITOR_COLUMNS =
  "visitors(name, phone_encrypted, id_number_encrypted, vehicle_reg_encrypted, purpose)";

type ReportVisitorRow = {
  name: string | null;
  phone_encrypted: string | null;
  id_number_encrypted: string | null;
  vehicle_reg_encrypted: string | null;
  purpose: string | null;
};

export async function GET(request: Request) {
  try {
    const { ctx, supabaseAdmin } = await requireRequestAuth(request, {
      roles: ["guard", "company_admin", "super_admin"],
      requireCompany: true,
    });

    const { searchParams } = new URL(request.url);
    const requestedCompanyId = searchParams.get("company_id");
    const status = searchParams.get("status");

    const companyId =
      ctx.role === "super_admin" ? (requestedCompanyId || ctx.companyId) : ctx.companyId;

    if (!companyId) {
      return NextResponse.json({ error: "Company context is required." }, { status: 400 });
    }

    assertCompanyAccess(ctx, companyId);

    let query = supabaseAdmin
      .from("incident_reports")
      .select(
        `
        id,
        company_id,
        visitor_id,
        gate_id,
        reported_by,
        reviewed_by,
        incident_type,
        urgency,
        description,
        action_taken,
        status,
        admin_notes,
        red_flag_id,
        created_at,
        reviewed_at,
        ${VISITOR_COLUMNS},
        gates(name),
        reporter:profiles!incident_reports_reported_by_fkey(full_name, role),
        reviewer:profiles!incident_reports_reviewed_by_fkey(full_name, role)
        `
      )
      .eq("company_id", companyId)
      .order("created_at", { ascending: false })
      .limit(500);

    if (status && status !== "all") {
      query = query.eq("status", status);
    }

    if (ctx.role === "guard") {
      query = query.eq("reported_by", ctx.userId);
    }

    const { data, error } = await query;
    if (error) throw error;

    const hydrated = (data || []).map((report) => {
      // The embedded visitor is one row; the generated type allows an array.
      const row = (Array.isArray(report.visitors) ? report.visitors[0] : report.visitors) as
        | ReportVisitorRow
        | null
        | undefined;
      return {
        ...report,
        visitors: row
          ? {
              name: row.name || "Visitor",
              phone: decryptField(row.phone_encrypted || "") || null,
              id_number: decryptField(row.id_number_encrypted || "") || null,
              vehicle_reg: decryptField(row.vehicle_reg_encrypted || "") || null,
              purpose: row.purpose || null,
            }
          : null,
      };
    });

    return NextResponse.json({ data: hydrated });
  } catch (error) {
    return apiErrorResponse(error, "Reports could not be loaded.");
  }
}

export async function POST(request: Request) {
  try {
    const { ctx, supabaseAdmin } = await requireRequestAuth(request, {
      roles: ["guard", "company_admin", "super_admin"],
      requireCompany: true,
    });

    const companyId = ctx.companyId;
    if (!companyId) {
      return NextResponse.json({ error: "Company context is required." }, { status: 400 });
    }

    assertCompanyAccess(ctx, companyId);

    const body = await request.json().catch(() => ({}));
    const incidentType = String(body.incident_type || "other");
    const urgency = String(body.urgency || "normal");
    const description = String(body.description || "").trim();
    const actionTaken = body.action_taken ? String(body.action_taken).trim() : null;

    if (!ALLOWED_TYPES.includes(incidentType)) {
      return NextResponse.json({ error: "Invalid report type." }, { status: 400 });
    }
    if (!ALLOWED_URGENCY.includes(urgency)) {
      return NextResponse.json({ error: "Invalid urgency level." }, { status: 400 });
    }
    if (description.length < 5) {
      return NextResponse.json({ error: "Please describe what happened." }, { status: 400 });
    }

    // Linked records must exist in this company. Another company's record gets
    // the same 404 as a missing one, so the route does not reveal that it exists.
    const visitorId = body.visitor_id || null;
    const gateId = body.gate_id || null;
    await assertBelongsToCompany(supabaseAdmin, "visitors", visitorId, companyId, "Visitor");
    await assertBelongsToCompany(supabaseAdmin, "gates", gateId, companyId, "Gate");

    const { data, error } = await supabaseAdmin
      .from("incident_reports")
      .insert({
        company_id: companyId,
        visitor_id: visitorId,
        gate_id: gateId,
        reported_by: ctx.userId,
        incident_type: incidentType,
        urgency,
        description,
        action_taken: actionTaken,
        status: "pending_review",
      })
      .select("id")
      .single();

    if (error) throw error;

    await logAudit(supabaseAdmin, {
      company_id: companyId,
      actor_id: ctx.userId,
      actor_role: ctx.role,
      action: "guard_report_created",
      resource_type: "incident_report",
      resource_id: data.id,
      metadata: {
        incidentType,
        urgency,
        visitorId,
        gateId,
      },
    });

    return NextResponse.json({ data }, { status: 201 });
  } catch (error) {
    return apiErrorResponse(error, "Report could not be saved.");
  }
}

export async function PATCH(request: Request) {
  try {
    const { ctx, supabaseAdmin } = await requireRequestAuth(request, {
      roles: ["company_admin", "super_admin"],
      requireCompany: true,
    });

    const body = await request.json().catch(() => ({}));
    const reportId = String(body.id || "");
    const status = String(body.status || "");
    const adminNotes = body.admin_notes ? String(body.admin_notes).trim() : null;
    const redFlagId = body.red_flag_id ? String(body.red_flag_id) : null;

    if (!reportId || !isUuid(reportId)) {
      return NextResponse.json({ error: "Report ID is required." }, { status: 400 });
    }
    if (!ALLOWED_STATUS.includes(status)) {
      return NextResponse.json({ error: "Invalid review status." }, { status: 400 });
    }
    if (redFlagId && !isUuid(redFlagId)) {
      return NextResponse.json({ error: "Invalid restricted visitor record." }, { status: 400 });
    }
    if (redFlagId && status !== "linked_to_restriction") {
      return NextResponse.json({ error: "A restricted visitor link requires linked_to_restriction status." }, { status: 400 });
    }

    let reportQuery = supabaseAdmin.from("incident_reports").select("id, company_id").eq("id", reportId);

    if (ctx.role !== "super_admin" && ctx.companyId) {
      reportQuery = reportQuery.eq("company_id", ctx.companyId);
    }

    const { data: existingReport, error: existingReportError } = await reportQuery.single();

    if (existingReportError || !existingReport) {
      return NextResponse.json({ error: "Report not found." }, { status: 404 });
    }

    const companyId = existingReport.company_id as string;
    assertCompanyAccess(ctx, companyId);

    if (redFlagId) {
      const { data: linkedRedFlag, error: linkedRedFlagError } = await supabaseAdmin
        .from("red_flags")
        .select("id")
        .eq("id", redFlagId)
        .eq("company_id", companyId)
        .single();

      if (linkedRedFlagError || !linkedRedFlag) {
        return NextResponse.json({ error: "Restricted visitor record not found." }, { status: 404 });
      }
    }

    const updatePayload: Record<string, unknown> = {
      status,
      admin_notes: adminNotes,
      reviewed_by: ctx.userId,
      reviewed_at: new Date().toISOString(),
    };

    if (status === "linked_to_restriction" && redFlagId) {
      updatePayload.red_flag_id = redFlagId;
    }

    const { error } = await supabaseAdmin
      .from("incident_reports")
      .update(updatePayload)
      .eq("id", reportId)
      .eq("company_id", companyId);

    if (error) throw error;

    await logAudit(supabaseAdmin, {
      company_id: companyId,
      actor_id: ctx.userId,
      actor_role: ctx.role,
      action: "incident_report_reviewed",
      resource_type: "incident_report",
      resource_id: reportId,
      metadata: { status },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    return apiErrorResponse(error, "Report could not be reviewed.");
  }
}
