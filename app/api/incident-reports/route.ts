import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { getAuthContextFromToken, getBearerToken, assertCompanyAccess } from "@/lib/api-auth";
import { logAudit } from "@/lib/audit-log";
import { decryptField } from "@/lib/crypto-fields";
import { isUuid } from "@/lib/validation";

function getSupabaseAdmin() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );
}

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

function decryptOrLegacy(encrypted: string | null | undefined, legacy: string | null | undefined): string {
  return decryptField(encrypted || "") || legacy || "";
}

async function getAuth(request: Request): Promise<{ profile: any; supabaseAdmin: any } | { error: string; status: number }> {
  const supabaseAdmin = getSupabaseAdmin();
  const token = getBearerToken(request);
  if (!token) {
    return { error: "Missing Authorization header", status: 401 };
  }
  const profile = await getAuthContextFromToken(supabaseAdmin, token);
  if (!profile) {
    return { error: "Unauthorized", status: 401 };
  }
  return { profile, supabaseAdmin };
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const requestedCompanyId = searchParams.get("company_id");
    const status = searchParams.get("status");

    const authResult = await getAuth(request);
    if ("error" in authResult) {
      return NextResponse.json({ error: authResult.error }, { status: authResult.status });
    }
    const { profile, supabaseAdmin } = authResult;

    const allowedRoles = ["guard", "company_admin", "super_admin"];
    if (!allowedRoles.includes(profile.role)) {
      return NextResponse.json({ error: "Forbidden: insufficient role" }, { status: 403 });
    }

    const companyId =
      profile.role === "super_admin"
        ? requestedCompanyId || profile.companyId
        : profile.companyId;

    if (!companyId) {
      return NextResponse.json({ error: "Company context is required." }, { status: 400 });
    }

    assertCompanyAccess(profile, companyId);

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
        visitors(name, phone, phone_encrypted, id_number, id_number_encrypted, vehicle_reg, vehicle_reg_encrypted, purpose),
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

    if (profile.role === "guard") {
      query = query.eq("reported_by", profile.userId);
    }

    const { data, error } = await query;
    if (error) throw error;

    const hydrated = (data || []).map((report: {
      visitors: { name: string | null; phone: string | null; phone_encrypted: string | null; id_number: string | null; id_number_encrypted: string | null; vehicle_reg: string | null; vehicle_reg_encrypted: string | null; purpose: string | null } | { name: string | null; phone: string | null; phone_encrypted: string | null; id_number: string | null; id_number_encrypted: string | null; vehicle_reg: string | null; vehicle_reg_encrypted: string | null; purpose: string | null }[] | null;
    }) => ({
      ...report,
      visitors: Array.isArray(report.visitors)
        ? report.visitors.map((v: { name: string | null; phone: string | null; phone_encrypted: string | null; id_number: string | null; id_number_encrypted: string | null; vehicle_reg: string | null; vehicle_reg_encrypted: string | null; purpose: string | null }) => ({
            name: v.name || "Visitor",
            phone: decryptOrLegacy(v.phone_encrypted, v.phone),
            id_number: decryptOrLegacy(v.id_number_encrypted, v.id_number),
            vehicle_reg: decryptOrLegacy(v.vehicle_reg_encrypted, v.vehicle_reg),
            purpose: v.purpose || null,
          }))
        : report.visitors
        ? {
            name: report.visitors.name || "Visitor",
            phone: decryptOrLegacy(report.visitors.phone_encrypted, report.visitors.phone),
            id_number: decryptOrLegacy(report.visitors.id_number_encrypted, report.visitors.id_number),
            vehicle_reg: decryptOrLegacy(report.visitors.vehicle_reg_encrypted, report.visitors.vehicle_reg),
            purpose: report.visitors.purpose || null,
          }
        : null,
    }));

    return NextResponse.json({ data: hydrated });
  } catch (error) {
    console.error("Incident reports fetch failed:", error);
    return NextResponse.json({ error: "Reports could not be loaded." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const supabaseAdmin = getSupabaseAdmin();
    const token = getBearerToken(request);
    if (!token) {
      return NextResponse.json({ error: "Missing Authorization header" }, { status: 401 });
    }
    const profile = await getAuthContextFromToken(supabaseAdmin, token);
    if (!profile) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const allowedRoles = ["guard", "company_admin", "super_admin"];
    if (!allowedRoles.includes(profile.role)) {
      return NextResponse.json({ error: "Forbidden: insufficient role" }, { status: 403 });
    }

    const body = await request.json();
    const companyId = profile.companyId;

    if (!companyId) {
      return NextResponse.json({ error: "Company context is required." }, { status: 400 });
    }

    assertCompanyAccess(profile, companyId);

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

    const { data, error } = await supabaseAdmin
      .from("incident_reports")
      .insert({
        company_id: companyId,
        visitor_id: body.visitor_id || null,
        gate_id: body.gate_id || null,
        reported_by: profile.userId,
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
      actor_id: profile.userId,
      actor_role: profile.role,
      action: "guard_report_created",
      resource_type: "incident_report",
      resource_id: data.id,
      metadata: {
        incidentType,
        urgency,
        visitorId: body.visitor_id || null,
        gateId: body.gate_id || null,
      },
    });

    return NextResponse.json({ data }, { status: 201 });
  } catch (error) {
    console.error("Incident report creation failed:", error);
    return NextResponse.json({ error: "Report could not be saved." }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  try {
    const supabaseAdmin = getSupabaseAdmin();
    const token = getBearerToken(request);
    if (!token) {
      return NextResponse.json({ error: "Missing Authorization header" }, { status: 401 });
    }
    const profile = await getAuthContextFromToken(supabaseAdmin, token);
    if (!profile) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const allowedRoles = ["company_admin", "super_admin"];
    if (!allowedRoles.includes(profile.role)) {
      return NextResponse.json({ error: "Forbidden: insufficient role" }, { status: 403 });
    }

    const body = await request.json();
    const reportId = String(body.id || "");
    const status = String(body.status || "");
    const adminNotes = body.admin_notes ? String(body.admin_notes).trim() : null;
    const redFlagId = body.red_flag_id ? String(body.red_flag_id) : null;

    if (!reportId) {
      return NextResponse.json({ error: "Report ID is required." }, { status: 400 });
    }

    if (!isUuid(reportId)) {
      return NextResponse.json({ error: "Invalid report ID." }, { status: 400 });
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

    let reportQuery = supabaseAdmin
      .from("incident_reports")
      .select("id, company_id")
      .eq("id", reportId);

    if (profile.role !== "super_admin" && profile.companyId) {
      reportQuery = reportQuery.eq("company_id", profile.companyId);
    }

    const { data: existingReport, error: existingReportError } = await reportQuery.single();

    if (existingReportError || !existingReport) {
      return NextResponse.json({ error: "Report not found." }, { status: 404 });
    }

    const companyId = existingReport.company_id as string;
    assertCompanyAccess(profile, companyId);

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
      reviewed_by: profile.userId,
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
      actor_id: profile.userId,
      actor_role: profile.role,
      action: "incident_report_reviewed",
      resource_type: "incident_report",
      resource_id: reportId,
      metadata: { status },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Incident report review failed:", error);
    return NextResponse.json({ error: "Report could not be reviewed." }, { status: 500 });
  }
}
