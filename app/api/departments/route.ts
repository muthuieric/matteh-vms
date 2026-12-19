import { NextResponse } from "next/server";
import {
  apiErrorResponse,
  assertCompanyAccess,
  getBearerToken,
  requireRequestAuth,
} from "@/lib/api-auth";
import { assertResourceCompanyAccess } from "@/lib/api-resources";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { clampText, isUuid } from "@/lib/validation";

const ADMIN_ROLES = ["company_admin", "super_admin"] as const;

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const companyId = searchParams.get("company_id");

    if (!companyId || !isUuid(companyId)) {
      return NextResponse.json({ error: "Missing or invalid company_id" }, { status: 400 });
    }

    // Authenticated staff may read the full rows for their own company.
    // The public visitor gate flow (no login) only needs id/name for its
    // dropdown, so unauthenticated reads are limited to those columns.
    const token = getBearerToken(request);
    if (token) {
      const { ctx, supabaseAdmin } = await requireRequestAuth(request);
      assertCompanyAccess(ctx, companyId);
      const { data, error } = await supabaseAdmin
        .from("departments")
        .select("id, company_id, name")
        .eq("company_id", companyId)
        .order("name", { ascending: true })
        .limit(500);
      if (error) throw error;
      return NextResponse.json({ data: data ?? [] });
    }

    const supabaseAdmin = getSupabaseAdmin();
    const { data, error } = await supabaseAdmin
      .from("departments")
      .select("id, company_id, name")
      .eq("company_id", companyId)
      .order("name", { ascending: true })
      .limit(500);

    if (error) throw error;
    return NextResponse.json({ data: data ?? [] });
  } catch (error) {
    return apiErrorResponse(error, "Failed to load departments");
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => null);
    const companyId = typeof body?.company_id === "string" ? body.company_id : "";
    const name = typeof body?.name === "string" ? clampText(body.name.trim(), 120) : "";

    if (!isUuid(companyId) || !name) {
      return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
    }

    const { supabaseAdmin } = await requireRequestAuth(request, {
      roles: [...ADMIN_ROLES],
      companyId,
    });

    const { data, error } = await supabaseAdmin
      .from("departments")
      .insert([{ company_id: companyId, name }])
      .select()
      .single();

    if (error) throw error;
    return NextResponse.json({ data });
  } catch (error) {
    return apiErrorResponse(error, "Failed to create department");
  }
}

export async function PUT(request: Request) {
  try {
    const body = await request.json().catch(() => null);
    const id = typeof body?.id === "string" ? body.id : "";
    const name = typeof body?.name === "string" ? clampText(body.name.trim(), 120) : "";

    if (!isUuid(id) || !name) {
      return NextResponse.json({ error: "Missing fields" }, { status: 400 });
    }

    const { ctx, supabaseAdmin } = await requireRequestAuth(request, {
      roles: [...ADMIN_ROLES],
    });
    await assertResourceCompanyAccess(supabaseAdmin, ctx, "departments", id);

    const { data, error } = await supabaseAdmin
      .from("departments")
      .update({ name })
      .eq("id", id)
      .select()
      .single();

    if (error) throw error;
    return NextResponse.json({ data });
  } catch (error) {
    return apiErrorResponse(error, "Failed to update department");
  }
}

export async function DELETE(request: Request) {
  try {
    const id = new URL(request.url).searchParams.get("id");
    if (!id || !isUuid(id)) {
      return NextResponse.json({ error: "Missing or invalid ID" }, { status: 400 });
    }

    const { ctx, supabaseAdmin } = await requireRequestAuth(request, {
      roles: [...ADMIN_ROLES],
    });
    await assertResourceCompanyAccess(supabaseAdmin, ctx, "departments", id);

    const { error } = await supabaseAdmin.from("departments").delete().eq("id", id);
    if (error) throw error;
    return NextResponse.json({ success: true });
  } catch (error) {
    return apiErrorResponse(error, "Failed to delete department");
  }
}
