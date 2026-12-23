import { NextResponse } from "next/server";
import { settlePayHeroTransaction, SETTLEMENT_COLUMNS, type SettlementTx } from "@/lib/billing/settlement";
import { requireRequestAuth, assertCompanyAccess, apiErrorResponse } from "@/lib/api-auth";
import { sanitizeSafeReference } from "@/lib/validation";

export async function GET(req: Request) {
  try {
    const { ctx, supabaseAdmin } = await requireRequestAuth(req, {
      allowLockedCompany: true,
      roles: ["company_admin", "super_admin"],
    });

    const reference = sanitizeSafeReference(new URL(req.url).searchParams.get("reference"));
    if (!reference) {
      return NextResponse.json({ error: "Invalid transaction reference." }, { status: 400 });
    }

    const { data: rows, error } = await supabaseAdmin
      .from("transactions")
      .select(SETTLEMENT_COLUMNS)
      .eq("provider", "payhero")
      .or(
        ["provider_reference", "checkout_request_id", "tracking_id", "external_reference"]
          .map((column) => `${column}.eq.${reference}`)
          .join(",")
      )
      .limit(1);
    if (error) throw error;

    const tx = rows?.[0] as SettlementTx | undefined;
    if (!tx) return NextResponse.json({ error: "Transaction not found." }, { status: 404 });
    assertCompanyAccess(ctx, tx.company_id);

    // Finished here means finished for polling. A later reversal arrives through the
    // callback or a recheck.
    if (tx.status === "paid" || tx.status === "reversed") {
      return NextResponse.json({ success: true, status: tx.status });
    }

    const result = await settlePayHeroTransaction(supabaseAdmin, tx, {
      source: "status",
      actorId: ctx.userId,
    });
    return NextResponse.json({ success: true, status: result.status });
  } catch (error) {
    return apiErrorResponse(error, "Payment status could not be checked.");
  }
}
