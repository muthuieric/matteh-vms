import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { getAuthContextFromToken, getBearerToken } from "@/lib/api-auth";

function getSupabaseAdmin() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );
}

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const supabaseAdmin = getSupabaseAdmin();
    const token = getBearerToken(request);
    if (!token) {
      return NextResponse.json({ error: "Missing Authorization header" }, { status: 401 });
    }
    const auth = await getAuthContextFromToken(supabaseAdmin, token);
    if (!auth || auth.role !== "super_admin") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    const [
      companiesRes,
      revenueRes,
      visitorsRes,
      todayVisitorsRes,
      pendingVisitorsRes,
      insideVisitorsRes,
      guardsRes,
      visitorCompaniesRes,
    ] = await Promise.all([
      supabaseAdmin.from("companies").select("id, name, logo_url, is_locked, hard_locked, current_balance, plan_tier, subscription_status"),
      supabaseAdmin.from("transactions").select("amount, status"),
      supabaseAdmin.from("visitors").select("id", { count: "exact", head: true }),
      supabaseAdmin.from("visitors").select("id", { count: "exact", head: true }).gte("created_at", startOfToday.toISOString()),
      supabaseAdmin.from("visitors").select("id", { count: "exact", head: true }).eq("status", "pending"),
      supabaseAdmin.from("visitors").select("id", { count: "exact", head: true }).eq("status", "checked_in"),
      supabaseAdmin.from("profiles").select("id", { count: "exact", head: true }).eq("role", "guard"),
      supabaseAdmin.from("visitors").select("company_id"),
    ]);

    if (companiesRes.error) throw companiesRes.error;
    if (revenueRes.error) throw revenueRes.error;
    if (visitorsRes.error) throw visitorsRes.error;
    if (todayVisitorsRes.error) throw todayVisitorsRes.error;
    if (pendingVisitorsRes.error) throw pendingVisitorsRes.error;
    if (insideVisitorsRes.error) throw insideVisitorsRes.error;
    if (guardsRes.error) throw guardsRes.error;
    if (visitorCompaniesRes.error) throw visitorCompaniesRes.error;

    const companies = companiesRes.data || [];
    const totalCompanies = companies.length;
    const activeCompanies = companies.filter((company) => !company.is_locked && !company.hard_locked).length;
    const goodStandingCompanies = companies.filter(
      (company) =>
        !company.is_locked &&
        !company.hard_locked &&
        (Number(company.current_balance || 0) <= 0 || company.subscription_status === "trial")
    ).length;
    const accountsOwing = companies.filter(
      (company) => !company.hard_locked && Number(company.current_balance || 0) > 0
    ).length;
    const totalRevenue = (revenueRes.data || []).reduce((sum, tx) => {
      const status = String(tx.status || "").toLowerCase();
      return status === "paid" || status === "completed" || status === "success" ? sum + Number(tx.amount || 0) : sum;
    }, 0);

    const companyCounts: Record<string, number> = {};
    (visitorCompaniesRes.data || []).forEach((visitor) => {
      if (visitor.company_id) {
        companyCounts[visitor.company_id] = (companyCounts[visitor.company_id] || 0) + 1;
      }
    });

    const topCompanies = companies
      .map((company) => ({
        id: company.id,
        name: company.name,
        logo_url: company.logo_url || null,
        visitors: companyCounts[company.id] || 0,
      }))
      .sort((a, b) => b.visitors - a.visitors)
      .slice(0, 6);

    return NextResponse.json({
      totalCompanies,
      activeCompanies,
      goodStandingCompanies,
      accountsOwing,
      totalRevenue,
      totalVisitors: visitorsRes.count || 0,
      todayVisitors: todayVisitorsRes.count || 0,
      totalGuards: guardsRes.count || 0,
      pendingVisitors: pendingVisitorsRes.count || 0,
      insideVisitors: insideVisitorsRes.count || 0,
      topCompanies,
    });
  } catch (error) {
    console.error("Superadmin stats error:", error);
    return NextResponse.json({ error: "Superadmin stats could not be loaded." }, { status: 500 });
  }
}
