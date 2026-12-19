import { NextResponse } from "next/server";
import {
  requireRequestAuth,
  assertCompanyAccess,
  apiErrorResponse,
} from "@/lib/api-auth";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { isUuid } from "@/lib/validation";

function configError(message = "Server configuration error") {
  return NextResponse.json({ error: message }, { status: 500 });
}

export async function POST(request: Request) {
  try {
    const { ctx, supabaseAdmin } = await requireRequestAuth(request, {
      roles: ["company_admin", "super_admin"],
      requireCompany: true,
    });

    const body = await request.json().catch(() => ({}));
    const {
      company_id: bodyCompanyId,
      name,
    } = body;

    const companyId = ctx.companyId;
    if (!companyId) {
      return NextResponse.json({ error: "Company context required" }, { status: 403 });
    }
    if (bodyCompanyId && bodyCompanyId !== companyId) {
      return NextResponse.json({ error: "company_id does not match your company" }, { status: 403 });
    }
    assertCompanyAccess(ctx, companyId);

    if (!name) {
      return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
    }

    const { data, error } = await supabaseAdmin
      .from("gates")
      .insert([{ company_id: companyId, name }])
      .select("id, company_id, name, created_at")
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json({ data });
  } catch (error) {
    return apiErrorResponse(error, "Gate creation failed");
  }
}

export async function GET(request: Request) {
  try {
    const { ctx, supabaseAdmin } = await requireRequestAuth(request, {
      roles: ["company_admin", "super_admin", "guard"],
      requireCompany: true,
    });

    const { searchParams } = new URL(request.url);
    const requestedCompanyId = searchParams.get("company_id");

    const companyId =
      ctx.role === "super_admin" && requestedCompanyId
        ? requestedCompanyId
        : ctx.companyId;

    if (!isUuid(companyId)) {
      return NextResponse.json({ error: "Invalid company_id" }, { status: 400 });
    }
    assertCompanyAccess(ctx, companyId);

    const { data, error } = await supabaseAdmin
      .from("gates")
      .select("id, company_id, name, created_at")
      .eq("company_id", companyId);

    if (error) return NextResponse.json({ error: error.message }, { status: 400 });

    return NextResponse.json({ data });
  } catch (error) {
    return apiErrorResponse(error, "Gate fetch failed");
  }
}

export async function DELETE(request: Request) {
  try {
    const { ctx, supabaseAdmin } = await requireRequestAuth(request, {
      roles: ["company_admin", "super_admin"],
      requireCompany: true,
    });

    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");

    if (!id || !isUuid(id)) {
      return NextResponse.json({ error: "Missing or invalid gate id" }, { status: 400 });
    }

    // Verify gate belongs to caller's company before deleting.
    const { data: gate } = await supabaseAdmin
      .from("gates")
      .select("id, company_id")
      .eq("id", id)
      .maybeSingle();

    if (!gate) {
      return NextResponse.json({ error: "Gate not found" }, { status: 404 });
    }

    assertCompanyAccess(ctx, gate.company_id);

    const { error } = await supabaseAdmin.from("gates").delete().eq("id", id);
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });

    return NextResponse.json({ success: true });
  } catch (error) {
    return apiErrorResponse(error, "Gate deletion failed");
  }
}

export async function PUT(request: Request) {
  try {
    const { ctx, supabaseAdmin } = await requireRequestAuth(request, {
      roles: ["company_admin", "super_admin"],
      requireCompany: true,
    });

    const body = await request.json().catch(() => ({}));
    const { id, name } = body;

    if (!id || !isUuid(id) || !name) {
      return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
    }

    // Verify gate belongs to caller's company before updating.
    const { data: gate } = await supabaseAdmin
      .from("gates")
      .select("id, company_id")
      .eq("id", id)
      .maybeSingle();

    if (!gate) {
      return NextResponse.json({ error: "Gate not found" }, { status: 404 });
    }

    assertCompanyAccess(ctx, gate.company_id);

    const { data, error } = await supabaseAdmin
      .from("gates")
      .update({ name })
      .eq("id", id)
      .eq("company_id", gate.company_id)
      .select("id, company_id, name, created_at")
      .single();
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });

    return NextResponse.json({ data });
  } catch (error) {
    return apiErrorResponse(error, "Gate update failed");
  }
}
