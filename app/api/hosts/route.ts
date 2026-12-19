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
const FULL_COLUMNS = "id, company_id, department_id, name, phone, email";
const PUBLIC_COLUMNS = "id, company_id, department_id, name";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const companyId = searchParams.get("company_id");

    if (!companyId || !isUuid(companyId)) {
      return NextResponse.json({ error: "Missing or invalid company_id" }, { status: 400 });
    }

    // Authenticated staff of this company get phone/email (needed by the
    // admin UI). The public gate flow (no login) only needs names for its
    // host dropdown — phone/email are personal data and must not be public.
    const token = getBearerToken(request);
    if (token) {
      const { ctx, supabaseAdmin } = await requireRequestAuth(request);
      assertCompanyAccess(ctx, companyId);
      const { data, error } = await supabaseAdmin
        .from("hosts")
        .select(FULL_COLUMNS)
        .eq("company_id", companyId)
        .order("name", { ascending: true })
        .limit(1000);
      if (error) throw error;
      return NextResponse.json({ data: data ?? [] });
    }

    const supabaseAdmin = getSupabaseAdmin();
    const { data, error } = await supabaseAdmin
      .from("hosts")
      .select(PUBLIC_COLUMNS)
      .eq("company_id", companyId)
      .order("name", { ascending: true })
      .limit(1000);

    if (error) throw error;
    return NextResponse.json({ data: data ?? [] });
  } catch (error) {
    return apiErrorResponse(error, "Failed to load hosts");
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => null);
    const companyId = typeof body?.company_id === "string" ? body.company_id : "";
    const departmentId = typeof body?.department_id === "string" ? body.department_id : "";
    const name = typeof body?.name === "string" ? clampText(body.name.trim(), 160) : "";
    const phone = typeof body?.phone === "string" ? clampText(body.phone.trim(), 32) : "";
    const email = typeof body?.email === "string" ? clampText(body.email.trim(), 254) : "";

    if (!isUuid(companyId) || !isUuid(departmentId) || !name) {
      return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
    }

    const { supabaseAdmin } = await requireRequestAuth(request, {
      roles: [...ADMIN_ROLES],
      companyId,
    });

    const { data, error } = await supabaseAdmin
      .from("hosts")
      .insert([
        {
          company_id: companyId,
          department_id: departmentId,
          name,
          phone,
          email: email || null,
        },
      ])
      .select(FULL_COLUMNS)
      .single();

    if (error) throw error;
    return NextResponse.json({ data });
  } catch (error) {
    return apiErrorResponse(error, "Failed to create host");
  }
}

export async function PUT(request: Request) {
  try {
    const body = await request.json().catch(() => null);
    const id = typeof body?.id === "string" ? body.id : "";
    const name = typeof body?.name === "string" ? clampText(body.name.trim(), 160) : "";
    const phone = typeof body?.phone === "string" ? clampText(body.phone.trim(), 32) : "";
    const email = typeof body?.email === "string" ? clampText(body.email.trim(), 254) : "";

    if (!isUuid(id) || !name) {
      return NextResponse.json({ error: "Missing fields" }, { status: 400 });
    }

    const { ctx, supabaseAdmin } = await requireRequestAuth(request, {
      roles: [...ADMIN_ROLES],
    });
    await assertResourceCompanyAccess(supabaseAdmin, ctx, "hosts", id);

    const { data, error } = await supabaseAdmin
      .from("hosts")
      .update({ name, phone, email: email || null })
      .eq("id", id)
      .select(FULL_COLUMNS)
      .single();

    if (error) throw error;
    return NextResponse.json({ data });
  } catch (error) {
    return apiErrorResponse(error, "Failed to update host");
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
    await assertResourceCompanyAccess(supabaseAdmin, ctx, "hosts", id);

    const { error } = await supabaseAdmin.from("hosts").delete().eq("id", id);
    if (error) throw error;
    return NextResponse.json({ success: true });
  } catch (error) {
    return apiErrorResponse(error, "Failed to delete host");
  }
}
