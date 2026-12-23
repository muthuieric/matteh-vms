import { NextResponse } from "next/server";
import { settlePayHeroTransaction, SETTLEMENT_COLUMNS, type SettlementTx } from "@/lib/billing/settlement";
import { requireRequestAuth, assertCompanyAccess, apiErrorResponse } from "@/lib/api-auth";
import { isUuid, sanitizeSafeReference } from "@/lib/validation";

export const dynamic = "force-dynamic";

/**
 * Rechecks one payment by reference, or every pending payment of the last 48 hours.
 * Given a reference it asks PayHero even when the payment is already paid, which is how a
 * reversal that never produced a callback is picked up.
 */
export async function POST(request: Request) {
  try {
    const { ctx, supabaseAdmin } = await requireRequestAuth(request, {
      allowLockedCompany: true,
      roles: ["company_admin", "super_admin"],
    });

    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const reference = sanitizeSafeReference(body.reference);
    if (body.reference && !reference) {
      return NextResponse.json({ error: "Invalid transaction reference." }, { status: 400 });
    }
    if (body.companyId && !isUuid(body.companyId)) {
      return NextResponse.json({ error: "Invalid company ID." }, { status: 400 });
    }

    const companyId = isUuid(body.companyId)
      ? body.companyId
      : ctx.role === "super_admin"
        ? null
        : ctx.companyId;
    if (companyId) assertCompanyAccess(ctx, companyId);
    else if (ctx.role !== "super_admin") {
      return NextResponse.json({ error: "Company context is required." }, { status: 403 });
    }

    let query = supabaseAdmin
      .from("transactions")
      .select(SETTLEMENT_COLUMNS)
      .eq("provider", "payhero")
      .order("created_at", { ascending: false });
    if (companyId) query = query.eq("company_id", companyId);
    query = reference
      ? query
          .or(
            ["provider_reference", "checkout_request_id", "tracking_id", "external_reference"]
              .map((column) => `${column}.eq.${reference}`)
              .join(",")
          )
          .limit(1)
      : query
          .eq("status", "pending")
          .gte("created_at", new Date(Date.now() - 48 * 60 * 60 * 1000).toISOString())
          .limit(50);

    const { data, error } = await query;
    if (error) throw error;
    const transactions = (data ?? []) as SettlementTx[];
    if (reference && transactions.length === 0) {
      return NextResponse.json({ error: "Transaction not found." }, { status: 404 });
    }

    const results = { checked: 0, paid: 0, reversed: 0, failed: 0, cancelled: 0, pending: 0, errors: 0 };
    for (const tx of transactions) {
      results.checked += 1;
      try {
        const { status } = await settlePayHeroTransaction(supabaseAdmin, tx, {
          source: "recheck",
          actorId: ctx.userId,
        });
        results[status] += 1;
      } catch (err) {
        results.errors += 1;
        console.error("PayHero recheck failed:", { transactionId: tx.id, error: err });
      }
    }

    return NextResponse.json({ success: true, ...results });
  } catch (error) {
    return apiErrorResponse(error, "PayHero recheck failed.");
  }
}
