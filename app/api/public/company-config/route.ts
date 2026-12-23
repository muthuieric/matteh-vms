import { NextResponse } from "next/server";
import { apiErrorResponse } from "@/lib/api-auth";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { isUuid } from "@/lib/validation";
import { createVisitorAccessToken, limitPublicCalls } from "@/lib/visitors/access";
import { loadCompanyRules } from "@/lib/visitors/company-rules";

/**
 * Everything the public visitor pages may know about a building: its name, form
 * rules, and the names of departments and hosts. The token it returns lets the
 * page call the visitor routes of this company for an hour.
 */
export async function GET(request: Request) {
  try {
    await limitPublicCalls(request, "company-config", 60);

    const companyId = new URL(request.url).searchParams.get("companyId");
    if (!isUuid(companyId)) {
      return NextResponse.json({ error: "Invalid company." }, { status: 400 });
    }

    const supabaseAdmin = getSupabaseAdmin();
    const rules = await loadCompanyRules(supabaseAdmin, companyId);

    let departments: { id: string; name: string }[] = [];
    let hosts: { id: string; name: string; department_id: string }[] = [];
    if (rules.askHost) {
      const [departmentRows, hostRows] = await Promise.all([
        supabaseAdmin
          .from("departments")
          .select("id, name")
          .eq("company_id", companyId)
          .order("name")
          .limit(500),
        supabaseAdmin
          .from("hosts")
          .select("id, name, department_id")
          .eq("company_id", companyId)
          .order("name")
          .limit(1000),
      ]);
      if (departmentRows.error) throw departmentRows.error;
      if (hostRows.error) throw hostRows.error;
      departments = departmentRows.data;
      hosts = hostRows.data;
    }

    return NextResponse.json(
      { rules, departments, hosts, token: createVisitorAccessToken(companyId) },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    return apiErrorResponse(error, "This building's visitor page could not be loaded.");
  }
}
