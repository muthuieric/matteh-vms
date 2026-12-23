import { NextResponse } from "next/server";
import {
  requireRequestAuth,
  assertCompanyAccess,
  apiErrorResponse,
} from "@/lib/api-auth";
import { runAfterResponse } from "@/lib/after-response";
import { ADMIN_NOTIFICATION_EMAIL, sendNewSupportTicketAlert } from "@/lib/email";
import { isUuid } from "@/lib/validation";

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

    // The ticket is saved: a failed alert is logged and changes nothing for the sender.
    runAfterResponse("Support ticket alert", async () => {
      if (!ADMIN_NOTIFICATION_EMAIL) {
        console.error("ADMIN_NOTIFICATION_EMAIL is not set. No alert for support ticket", data.id);
        return;
      }
      const { data: company, error: companyError } = await supabaseAdmin
        .from("companies")
        .select("name")
        .eq("id", companyId)
        .maybeSingle();
      if (companyError) console.error("Company name for the alert not loaded:", companyError);
      const result = await sendNewSupportTicketAlert({
        to: ADMIN_NOTIFICATION_EMAIL,
        ticketId: data.id,
        ticketSubject: String(subject),
        ticketDescription: String(description),
        companyName: company?.name ?? companyId,
        senderRole: ctx.role,
        senderEmail: ctx.email,
      });
      if (!result.success) {
        console.error("Support ticket alert was not sent:", data.id, result.error);
      }
    });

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
    return apiErrorResponse(error, "Support tickets could not be loaded.");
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

    if (!isUuid(id) || !status) {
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