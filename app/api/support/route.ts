import { NextResponse } from "next/server";
import {
  requireRequestAuth,
  assertCompanyAccess,
  apiErrorResponse,
} from "@/lib/api-auth";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { isUuid } from "@/lib/validation";

export async function POST(request: Request) {
  try {
    const { ctx, supabaseAdmin } = await requireRequestAuth(request, {
      requireCompany: true,
    });

    const body = await request.json().catch(() => ({}));
    const {
      company_id: bodyCompanyId,
      subject,
      description,
    } = body;

    const companyId = ctx.companyId;
    if (!companyId) {
      return NextResponse.json({ error: "Company context required" }, { status: 403 });
    }
    if (bodyCompanyId && bodyCompanyId !== companyId) {
      return NextResponse.json({ error: "company_id does not match your company" }, { status: 403 });
    }
    assertCompanyAccess(ctx, companyId);

    if (!subject || !description) {
      return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
    }

    const { data, error } = await supabaseAdmin
      .from("support_tickets")
      .insert([
        { company_id: companyId, subject, description, created_by: ctx.userId },
      ])
      .select()
      .single();

    if (error) throw error;

    return NextResponse.json({ data });
  } catch (error) {
    return apiErrorResponse(error, "Support ticket creation failed");
  }
}

export async function GET(request: Request) {
  try {
    const { ctx, supabaseAdmin } = await requireRequestAuth(request, {
      roles: ["company_admin", "super_admin"],
      requireCompany: true,
    });

    const { searchParams } = new URL(request.url);
    const requestedCompanyId = searchParams.get("company_id");
    const all = searchParams.get("all") === "true";

    const companyId =
      ctx.role === "super_admin" && all && requestedCompanyId
        ? requestedCompanyId
        : ctx.companyId;

    if (!isUuid(companyId)) {
      return NextResponse.json({ error: "Invalid company_id" }, { status: 400 });
    }
    assertCompanyAccess(ctx, companyId);

    const query = supabaseAdmin
      .from("support_tickets")
      .select("id, company_id, subject, description, status, created_by, created_at, updated_at")
      .eq("company_id", companyId)
      .order("created_at", { ascending: false });

    const { data, error } = await query;
    if (error) throw error;

    return NextResponse.json({ data });
  } catch (error) {
    return apiErrorResponse(error, "Support tickets could not be loaded.");
  }
}

export async function PATCH(request: Request) {
  try {
    const { ctx, supabaseAdmin } = await requireRequestAuth(request, {
      roles: ["company_admin", "super_admin"],
      requireCompany: true,
    });

    const body = await request.json().catch(() => ({}));
    const { id, status } = body;

    if (!id || !status) {
      return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
    }

    const allowed = ["pending", "in_progress", "resolved"];
    if (!allowed.includes(status)) {
      return NextResponse.json({ error: "Invalid status value" }, { status: 400 });
    }

    // Verify ticket belongs to caller's company before mutating.
    const { data: ticket } = await supabaseAdmin
      .from("support_tickets")
      .select("id, company_id")
      .eq("id", id)
      .maybeSingle();

    if (!ticket) {
      return NextResponse.json({ error: "Ticket not found" }, { status: 404 });
    }

    assertCompanyAccess(ctx, ticket.company_id);

    const { data, error } = await supabaseAdmin
      .from("support_tickets")
      .update({ status })
      .eq("id", id)
      .eq("company_id", ticket.company_id)
      .select()
      .single();

    if (error) throw error;

    return NextResponse.json({ data });
  } catch (error) {
    return apiErrorResponse(error, "Support ticket update failed");
  }
}
