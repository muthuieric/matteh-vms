// app/api/payhero/initiate/route.ts

import { NextResponse } from "next/server";
import { getCurrentBillingSummary, createSupabaseAdmin } from "@/lib/billing/server";
import { initiatePayHeroPayment } from "@/lib/payhero";
import { getAppUrl } from "@/lib/app-url";
import { requireRole, assertCompanyAccess, getBearerToken, getAuthContextFromToken } from "@/lib/api-auth";
import { requireKenyanPhoneNumber, requireUuid } from "@/lib/validation";

export async function POST(req: Request) {
  try {
    const { companyId, phoneNumber } = await req.json();
    const safeCompanyId = requireUuid(companyId, "companyId");
    const normalizedPhone = requireKenyanPhoneNumber(phoneNumber);

    const supabaseAdmin = createSupabaseAdmin();
    const token = getBearerToken(req);
    if (!token) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const ctx = await getAuthContextFromToken(supabaseAdmin, token);
    if (!ctx || !["company_admin", "superadmin"].includes(ctx.role)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const { userId, role, companyId: userCompanyId } = { userId: ctx.userId, role: ctx.role, companyId: ctx.companyId };
    assertCompanyAccess({ userId, role, companyId: userCompanyId, gateId: null }, safeCompanyId);

    const channelId = process.env.PAYHERO_CHANNEL_ID;
    if (!channelId) {
      console.error("Missing PayHero channel configuration.");
      return NextResponse.json({ error: "Payment could not be started. Please try again." }, { status: 500 });
    }

    const summary = await getCurrentBillingSummary(safeCompanyId, supabaseAdmin);
    if (summary.isLocked && summary.isTrial === false) {
      return NextResponse.json({ error: "Payment could not be started. Please contact support." }, { status: 403 });
    }
    if (summary.isTrial) {
      return NextResponse.json({ error: "Your trial is active. No payment is due." }, { status: 400 });
    }
    if (summary.totalAmount <= 0) {
      return NextResponse.json({ error: "Your current plan is Free or your account has no payment due." }, { status: 400 });
    }

    const appUrl = getAppUrl();
    const callbackUrl = process.env.PAYHERO_CALLBACK_URL || `${appUrl}/api/payhero/callback`;
    const periodKey = summary.billingPeriodStart.split("T")[0].slice(0, 7);
    const externalReference = `KRB-${safeCompanyId}-${periodKey}-${Date.now()}`;

    const recentPending = await supabaseAdmin
      .from("transactions")
      .select("id")
      .eq("company_id", safeCompanyId)
      .eq("provider", "payhero")
      .eq("status", "pending")
      .gte("created_at", new Date(Date.now() - 60_000).toISOString())
      .limit(1);

    if (recentPending.data?.length) {
      return NextResponse.json(
        { error: "A payment request was already started. Please wait a moment before trying again." },
        { status: 429 }
      );
    }

    const response = await initiatePayHeroPayment({
      amount: summary.totalAmount,
      phoneNumber: normalizedPhone,
      channelId,
      externalReference,
      callbackUrl,
    });

    const checkoutRequestId =
      response.CheckoutRequestID || response.CheckoutRequestId || response.checkout_request_id || response.checkoutRequestId || response.reference;

    await supabaseAdmin.from("transactions").insert({
      company_id: safeCompanyId,
      amount: summary.totalAmount,
      currency: "KES",
      provider: "payhero",
      tracking_id: String(checkoutRequestId || externalReference),
      provider_reference: String(response.reference || checkoutRequestId || externalReference),
      checkout_request_id: checkoutRequestId ? String(checkoutRequestId) : null,
      external_reference: externalReference,
      phone_number: normalizedPhone,
      status: "pending",
      billing_period_key: periodKey,
      billing_period_start: summary.billingPeriodStart,
      billing_period_end: summary.billingPeriodEnd,
      plan_name: summary.planTier,
      base_price: summary.basePrice,
      included_visitors: summary.includedVisitors,
      extra_visitor_rate: 0,
      visitor_count: summary.visitorCount,
      extra_visitors: summary.extraVisitors,
      extra_visitor_charges: summary.extraCharges,
      total_amount: summary.totalAmount,
      current_balance: summary.currentBalance,
      raw_initiate_response: response,
    });

    return NextResponse.json({
      success: true,
      status: "pending",
      reference: String(checkoutRequestId || externalReference),
      externalReference,
      message: response.message || "M-Pesa prompt sent. Complete the payment on your phone.",
    });
  } catch (error) {
    console.error("PayHero initiate error:", error);
    const message = error instanceof Error ? error.message : "Payment could not be started. Please try again.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}