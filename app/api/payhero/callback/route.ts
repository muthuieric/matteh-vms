import crypto from "crypto";
import { NextResponse } from "next/server";
import {
  createSupabaseAdmin,
  markCompanyPaymentSuccessful,
  reconcileCompanyBilling,
} from "@/lib/billing/server";
import {
  getPayHeroExternalReference,
  getPayHeroReference,
  normalizePayHeroProviderStatus,
} from "@/lib/payhero";
import { safeNumber, sanitizeSafeReference } from "@/lib/validation";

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

function timingSafeEqualStr(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function verifyCallbackSecret(req: Request): boolean {
  const secret = process.env.PAYHERO_CALLBACK_SECRET;
  if (!secret) return false;
  const provided = req.headers.get("x-payhero-callback-secret") || "";
  if (!provided) return false;
  return timingSafeEqualStr(provided, secret);
}

export async function POST(req: Request) {
  try {
    if (!verifyCallbackSecret(req)) {
      return NextResponse.json({ error: "Invalid callback signature." }, { status: 401 });
    }

    const rawBody = await req.text();
    if (!rawBody || rawBody.length > 256_000) {
      return NextResponse.json({ error: "Invalid callback payload size." }, { status: 400 });
    }

    const body = JSON.parse(rawBody) as Record<string, unknown>;
    const payload = (
      body.response && typeof body.response === "object" ? body.response : body
    ) as Record<string, unknown>;

    const providerReference = sanitizeSafeReference(getPayHeroReference(payload));
    const externalReference = sanitizeSafeReference(getPayHeroExternalReference(payload));
    const status = normalizePayHeroProviderStatus(payload);

    if (!providerReference && !externalReference) {
      return NextResponse.json({ error: "Missing PayHero transaction reference." }, { status: 400 });
    }

    const supabaseAdmin = createSupabaseAdmin();
    const orFilters = [
      providerReference ? `provider_reference.eq.${providerReference}` : "",
      providerReference ? `checkout_request_id.eq.${providerReference}` : "",
      providerReference ? `tracking_id.eq.${providerReference}` : "",
      externalReference ? `external_reference.eq.${externalReference}` : "",
    ].filter(Boolean);

    const { data: existingRows, error: fetchError } = await supabaseAdmin
      .from("transactions")
      .select(
        "id, company_id, amount, currency, status, provider_reference, checkout_request_id, tracking_id, external_reference, phone_number, mpesa_receipt_number, paid_at, reversed_at, updated_at, created_at"
      )
      .eq("provider", "payhero")
      .or(orFilters.join(","))
      .order("created_at", { ascending: false })
      .limit(1);

    if (fetchError) throw fetchError;

    const existing = existingRows?.[0];
    if (!existing) {
      return NextResponse.json(
        { error: "Unable to match callback to a pending transaction." },
        { status: 404 }
      );
    }

    const refCompanyId = companyIdFromExternalReference(externalReference);
    if (refCompanyId && refCompanyId !== existing.company_id) {
      return NextResponse.json({ error: "Reference company mismatch." }, { status: 400 });
    }
    const companyId = existing.company_id;

    // Never allow a late failed/pending callback to overwrite an already-paid transaction
    if (String(existing.status || "").toLowerCase() === "paid" && status !== "reversed") {
      return NextResponse.json({ success: true, status: "paid", idempotent: true });
    }

    const expectedAmount = Number(existing.amount || 0);
    const providerAmount = safeNumber(
      getPayloadValue(payload, ["Amount", "amount"]),
      expectedAmount
    );

    if (status === "paid" && Math.round(providerAmount) !== Math.round(expectedAmount)) {
      await supabaseAdmin
        .from("transactions")
        .update({
          status: "failed",
          raw_callback_payload: body,
          updated_at: new Date().toISOString(),
        })
        .eq("id", existing.id)
        .neq("status", "paid");
      await reconcileCompanyBilling(companyId);
      return NextResponse.json({ error: "Payment amount mismatch." }, { status: 400 });
    }

    const paidAt =
      status === "paid" ? existing.paid_at || new Date().toISOString() : existing.paid_at || null;
    const reversedAt =
      status === "reversed" ? new Date().toISOString() : existing.reversed_at || null;

    const baseUpdate = {
      amount: expectedAmount,
      currency: "KES",
      provider_reference: providerReference || existing.provider_reference || externalReference,
      checkout_request_id: providerReference || existing.checkout_request_id || null,
      external_reference: externalReference || existing.external_reference || null,
      tracking_id: providerReference || existing.tracking_id || externalReference,
      phone_number: String(
        getPayloadValue(payload, ["Phone", "phone", "phone_number", "PhoneNumber"]) ||
          existing.phone_number ||
          ""
      ),
      mpesa_receipt_number: String(
        getPayloadValue(payload, [
          "MpesaReceiptNumber",
          "TransactionReceipt",
          "mpesa_receipt_number",
        ]) ||
          existing.mpesa_receipt_number ||
          ""
      ),
      status,
      raw_callback_payload: body,
      updated_at: new Date().toISOString(),
      paid_at: paidAt,
      reversed_at: reversedAt,
    };

    if (status === "paid") {
      const { data: claimed, error: claimError } = await supabaseAdmin
        .from("transactions")
        .update(baseUpdate)
        .eq("id", existing.id)
        .neq("status", "paid")
        .select("id");

      if (claimError) throw claimError;
      if (!claimed || claimed.length === 0) {
        return NextResponse.json({ success: true, status: "paid", idempotent: true });
      }

      const paidPeriod = paidAt
        ? await markCompanyPaymentSuccessful(companyId, paidAt, expectedAmount)
        : null;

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
    } else if (status === "reversed") {
      await supabaseAdmin.from("transactions").update(baseUpdate).eq("id", existing.id);
      await reconcileCompanyBilling(companyId);
    } else {
      await supabaseAdmin
        .from("transactions")
        .update(baseUpdate)
        .eq("id", existing.id)
        .neq("status", "paid");
      await reconcileCompanyBilling(companyId);
    }

    return NextResponse.json({ success: true, status });
  } catch (error) {
    console.error("PayHero callback error:", error);
    const message = error instanceof Error ? error.message : "PayHero callback failed.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}