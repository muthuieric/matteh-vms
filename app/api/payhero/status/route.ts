import { NextResponse } from "next/server";
import {
  createSupabaseAdmin,
  markCompanyPaymentSuccessful,
  reconcileCompanyBilling,
} from "@/lib/billing/server";
import { getPayHeroTransactionStatus, normalizePayHeroProviderStatus } from "@/lib/payhero";
import { requireRequestAuth, assertCompanyAccess, apiErrorResponse } from "@/lib/api-auth";
import { safeNumber, sanitizeSafeReference } from "@/lib/validation";

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const reference = sanitizeSafeReference(searchParams.get("reference"));

    if (!reference) {
      return NextResponse.json({ error: "Invalid transaction reference." }, { status: 400 });
    }

    const { ctx } = await requireRequestAuth(req, { roles: ["company_admin", "super_admin"] });

    const supabaseAdmin = createSupabaseAdmin();
    const { data: existingRows, error: fetchError } = await supabaseAdmin
      .from("transactions")
      .select("id, company_id, amount, status, paid_at, reversed_at")
      .eq("provider", "payhero")
      .or(
        `provider_reference.eq.${reference},checkout_request_id.eq.${reference},tracking_id.eq.${reference}`
      )
      .limit(1);

    if (fetchError) throw fetchError;

    const existing = existingRows?.[0];
    if (!existing) {
      return NextResponse.json({ error: "Transaction not found." }, { status: 404 });
    }

    assertCompanyAccess(ctx, existing.company_id);

    const currentStatus = String(existing.status || "").toLowerCase();
    if (currentStatus === "paid") {
      return NextResponse.json({ success: true, status: "paid", idempotent: true });
    }

    const statusData = await getPayHeroTransactionStatus(reference);
    const normalizedStatus = normalizePayHeroProviderStatus(statusData);
    const expectedAmount = Number(existing.amount || 0);
    const providerAmount = safeNumber(statusData.Amount ?? statusData.amount, expectedAmount);

    if (normalizedStatus === "paid" && Math.round(providerAmount) !== Math.round(expectedAmount)) {
      await supabaseAdmin
        .from("transactions")
        .update({
          status: "failed",
          raw_callback_payload: statusData,
          updated_at: new Date().toISOString(),
        })
        .eq("id", existing.id)
        .neq("status", "paid");
      await reconcileCompanyBilling(existing.company_id);
      return NextResponse.json({ error: "Payment amount mismatch." }, { status: 400 });
    }

    const paidAt =
      normalizedStatus === "paid"
        ? existing.paid_at || new Date().toISOString()
        : existing.paid_at;

    if (normalizedStatus === "paid") {
      const { data: claimed } = await supabaseAdmin
        .from("transactions")
        .update({
          status: "paid",
          raw_callback_payload: statusData,
          updated_at: new Date().toISOString(),
          paid_at: paidAt,
        })
        .eq("id", existing.id)
        .neq("status", "paid")
        .select("id");

      if (claimed && claimed.length > 0 && paidAt) {
        const paidPeriod = await markCompanyPaymentSuccessful(
          existing.company_id,
          paidAt,
          expectedAmount
        );
        if (paidPeriod) {
          await supabaseAdmin
            .from("transactions")
            .update({
              billing_period_key: paidPeriod.periodKey,
              billing_period_start: paidPeriod.periodStart,
              billing_period_end: paidPeriod.periodEnd,
              current_balance: 0,
            })
            .eq("id", existing.id);
        }
      }
    } else {
      await supabaseAdmin
        .from("transactions")
        .update({
          status: normalizedStatus,
          raw_callback_payload: statusData,
          updated_at: new Date().toISOString(),
          reversed_at:
            normalizedStatus === "reversed"
              ? new Date().toISOString()
              : existing.reversed_at,
        })
        .eq("id", existing.id)
        .neq("status", "paid");

      await reconcileCompanyBilling(existing.company_id);
    }

    return NextResponse.json({ success: true, status: normalizedStatus });
  } catch (error) {
    if (error instanceof Error && error.name === "ApiAuthError") {
      return apiErrorResponse(error);
    }
    console.error("PayHero status error:", error);
    const message = error instanceof Error ? error.message : "Payment status could not be checked.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}