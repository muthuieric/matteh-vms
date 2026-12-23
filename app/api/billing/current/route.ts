import { NextResponse } from "next/server";
import { requireRequestAuth, assertCompanyAccess, apiErrorResponse } from "@/lib/api-auth";
import { computeBillingQuote } from "@/lib/billing/server";
import type { BillingOverview, BillingTransaction } from "@/lib/billing/types";
import { companyLock } from "@/lib/company-access";
import { isUuid } from "@/lib/validation";

/** Everything the billing page shows, including the exact amount initiate will charge. */
export async function GET(req: Request) {
  try {
    const { ctx, supabaseAdmin } = await requireRequestAuth(req, {
      allowLockedCompany: true,
      roles: ["company_admin", "super_admin"],
    });

    const companyId = new URL(req.url).searchParams.get("companyId") ?? ctx.companyId;
    if (!isUuid(companyId)) {
      return NextResponse.json({ error: "Invalid company ID" }, { status: 400 });
    }
    assertCompanyAccess(ctx, companyId);

    const [{ quote }, company, transactions] = await Promise.all([
      computeBillingQuote(supabaseAdmin, companyId),
      supabaseAdmin
        .from("companies")
        .select("subscription_status, subscription_ends_at, is_locked, hard_locked, amount_paid")
        .eq("id", companyId)
        .single(),
      supabaseAdmin
        .from("transactions")
        .select("id, created_at, amount, status, tracking_id, mpesa_receipt_number")
        .eq("company_id", companyId)
        .order("created_at", { ascending: false })
        .limit(200),
    ]);
    if (company.error) throw company.error;
    if (transactions.error) throw transactions.error;

    const overview: BillingOverview = {
      quote,
      subscriptionStatus: company.data.subscription_status,
      subscriptionEndsAt: company.data.subscription_ends_at,
      isLocked: companyLock(company.data) !== null,
      totalPaid: Number(company.data.amount_paid ?? 0),
      transactions: (transactions.data ?? []) as BillingTransaction[],
    };
    return NextResponse.json(overview);
  } catch (error) {
    return apiErrorResponse(error, "Billing summary could not be loaded.");
  }
}
