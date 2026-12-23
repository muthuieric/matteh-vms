import { NextResponse } from "next/server";
import {
  requireRequestAuth,
  assertCompanyAccess,
  apiErrorResponse,
  ApiAuthError,
} from "@/lib/api-auth";
import { isUuid } from "@/lib/validation";

function describeUnknownError(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message.trim()) return error.message;
  if (
    error &&
    typeof error === "object" &&
    "message" in error &&
    typeof (error as { message?: unknown }).message === "string" &&
    (error as { message: string }).message.trim()
  ) {
    return (error as { message: string }).message;
  }
  return fallback;
}

export async function POST(request: Request) {
  try {
    const { ctx, supabaseAdmin } = await requireRequestAuth(request, {
      allowLockedCompany: true,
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
      allowLockedCompany: true,
      roles: ["company_admin", "super_admin"],
      requireCompany: false,
    });

    const { searchParams } = new URL(request.url);
    const requestedCompanyId = searchParams.get("company_id");
    const all = searchParams.get("all") === "true";
    const isSuper = ctx.role === "super_admin";

    let companyId: string | null = ctx.companyId;

    if (all && isSuper) {
      if (requestedCompanyId) {
        if (!isUuid(requestedCompanyId)) {
          return NextResponse.json({ error: "Invalid company_id" }, { status: 400 });
        }
        companyId = requestedCompanyId;
      } else {
        companyId = null;
      }
    } else if (!ctx.companyId) {
      return NextResponse.json({ error: "Company context required" }, { status: 403 });
    }

    if (companyId) {
      if (!isUuid(companyId)) {
        return NextResponse.json({ error: "Invalid company_id" }, { status: 400 });
      }
      assertCompanyAccess(ctx, companyId);
    }

    let query = supabaseAdmin
      .from("support_tickets")
      .select(
        "id, company_id, subject, description, status, created_by, created_at, companies(name)"
      )
      .order("created_at", { ascending: false });

    if (companyId) query = query.eq("company_id", companyId);

    const { data, error } = await query;
    if (error) throw error;

    return NextResponse.json({ data });
  } catch (error) {
    if (error instanceof ApiAuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }

    console.error("Failed to load support tickets:", error);
    return NextResponse.json(
      { error: describeUnknownError(error, "Support tickets could not be loaded.") },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    const { ctx, supabaseAdmin } = await requireRequestAuth(request, {
      allowLockedCompany: true,
      roles: ["company_admin", "super_admin"],
      requireCompany: false,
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

    // Verify ticket exists before mutating.
    const { data: ticket } = await supabaseAdmin
      .from("support_tickets")
      .select("id, company_id")
      .eq("id", id)
      .maybeSingle();

    if (!ticket) {
      return NextResponse.json({ error: "Ticket not found" }, { status: 404 });
    }

    if (ctx.role !== "super_admin") {
      assertCompanyAccess(ctx, ticket.company_id);
    }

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