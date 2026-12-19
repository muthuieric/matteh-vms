// app/api/payhero/callback/route.ts

import crypto from "crypto";
import { NextResponse } from "next/server";
import { createSupabaseAdmin, markCompanyPaymentSuccessful, reconcileCompanyBilling } from "@/lib/billing/server";
import { getPayHeroExternalReference, getPayHeroReference, normalizePayHeroProviderStatus } from "@/lib/payhero";
import { safeNumber } from "@/lib/validation";

function getPayloadValue(payload: Record<string, unknown>, keys: string[]) {
  for (const key of keys) {
    if (payload[key] !== undefined && payload[key] !== null) return payload[key];
  }
  return null;
}

function companyIdFromExternalReference(reference: string) {
  const match = reference.match(/^KRB-([0-9a-f-]{36})-/i);
  return match?.[1] || null;
}

function getCallbackStatus(payload: Record<string, unknown>) {
  return normalizePayHeroProviderStatus(payload);
}

function verifyCallbackSecret(req: Request): boolean {
  const secret = process.env.PAYHERO_CALLBACK_SECRET;
  if (!secret) {
    // Callback secret MUST be configured in production. Reject if missing.
    return false;
  }
  const provided = req.headers.get("x-payhero-callback-secret") || "";
  if (!provided) return false;
  return provided.length === secret.length &&
    requireTimingSafeEqual(provided, secret);
}

function requireTimingSafeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export async function POST(req: Request) {
  try {
    if (!verifyCallbackSecret(req)) {
      return NextResponse.json({ error: "Invalid callback signature." }, { status: 401 });
    }

    const body = await req.json();
    const payload = (body.response && typeof body.response === "object" ? body.response : body) as Record<string, unknown>;
    const providerReference = getPayHeroReference(payload);
    const externalReference = getPayHeroExternalReference(payload);
    const status = getCallbackStatus(payload);

    if (!providerReference && !externalReference) {
      return NextResponse.json({ error: "Missing PayHero transaction reference." }, { status: 400 });
    }

    const supabaseAdmin = createSupabaseAdmin();
    const query = supabaseAdmin
      .from("transactions")
      .select("id, company_id, amount, currency, status, provider_reference, checkout_request_id, tracking_id, external_reference, phone_number, mpesa_receipt_number, paid_at, reversed_at, updated_at, created_at, raw_callback_payload")
      .eq("provider", "payhero")
      .or(
        [
          providerReference ? `provider_reference.eq.${providerReference}` : "",
          providerReference ? `checkout_request_id.eq.${providerReference}` : "",
          providerReference ? `tracking_id.eq.${providerReference}` : "",
          externalReference ? `external_reference.eq.${externalReference}` : "",
        ]
          .filter(Boolean)
          .join(",")
      )
      .order("created_at", { ascending: false })
      .limit(1);

    const { data: existingRows, error: fetchError } = await query;
    if (fetchError) {
      throw fetchError;
    }

    const existing = existingRows?.[0];
    const companyId = existing?.company_id || companyIdFromExternalReference(externalReference);
    if (!companyId) {
      return NextResponse.json({ error: "Unable to match callback to a company." }, { status: 400 });
    }

    if (!existing) {
      return NextResponse.json({ error: "Unable to match callback to a pending transaction." }, { status: 400 });
    }

    const providerAmount = safeNumber(getPayloadValue(payload, ["Amount", "amount"]), Number(existing.amount || 0));
    const expectedAmount = Number(existing.amount || 0);
    if (status === "paid" && Math.round(providerAmount) !== Math.round(expectedAmount)) {
      await supabaseAdmin
        .from("transactions")
        .update({
          status: "failed",
          raw_callback_payload: body,
          updated_at: new Date().toISOString(),
        })
        .eq("id", existing.id);
      await reconcileCompanyBilling(companyId);
      return NextResponse.json({ error: "Payment amount mismatch." }, { status: 400 });
    }

    const amount = expectedAmount;
    const paidAt = status === "paid" ? existing?.paid_at || new Date().toISOString() : existing?.paid_at || null;
    const reversedAt = status === "reversed" ? new Date().toISOString() : existing?.reversed_at || null;
    const baseUpdate = {
      company_id: companyId,
      amount,
      currency: "KES",
      provider: "payhero",
      provider_reference: providerReference || existing?.provider_reference || externalReference,
      checkout_request_id: providerReference || existing?.checkout_request_id || null,
      external_reference: externalReference || existing?.external_reference || null,
      tracking_id: providerReference || existing?.tracking_id || externalReference,
      phone_number: String(getPayloadValue(payload, ["Phone", "phone", "phone_number", "PhoneNumber"]) || existing?.phone_number || ""),
      mpesa_receipt_number: String(getPayloadValue(payload, ["MpesaReceiptNumber", "TransactionReceipt", "mpesa_receipt_number"]) || existing?.mpesa_receipt_number || ""),
      status,
      raw_callback_payload: body,
      updated_at: new Date().toISOString(),
      paid_at: paidAt,
      reversed_at: reversedAt,
    };

    if (status === "paid") {
      // Idempotency claim: only the callback that actually transitions the row to
      // "paid" may credit billing. Concurrent/duplicate callbacks lose the claim
      // (0 rows updated) and return success without double-crediting.
      const claim = await supabaseAdmin
        .from("transactions")
        .update(baseUpdate)
        .eq("id", existing.id)
        .neq("status", "paid")
        .select("id");

      if (!claim.data || claim.data.length === 0) {
        return NextResponse.json({ success: true, status: "paid", idempotent: true });
      }

      const paidPeriod = paidAt ? await markCompanyPaymentSuccessful(companyId, paidAt, amount) : null;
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
    } else {
      await supabaseAdmin.from("transactions").update(baseUpdate).eq("id", existing.id);
      await reconcileCompanyBilling(companyId);
    }

    return NextResponse.json({ success: true, status });
  } catch (error) {
    console.error("PayHero callback error:", error);
    const message = error instanceof Error ? error.message : "PayHero callback failed.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}