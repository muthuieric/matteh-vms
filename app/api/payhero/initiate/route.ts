import crypto from "crypto";
import { NextResponse } from "next/server";
import { requireRequestAuth, assertCompanyAccess, apiErrorResponse } from "@/lib/api-auth";
import { createSupabaseAdmin } from "@/lib/billing/server";
import { isUuid, isValidKenyanPhone, requireKenyanPhoneNumber } from "@/lib/validation";

const IDEMPOTENCY_KEY_REGEX = /^[A-Za-z0-9._-]{8,128}$/;

// Fallback server-side plan catalog (prefer reading active pricing from DB if available).
const SERVER_PLAN_PRICES_KES: Record<string, { amount: number; months: number; label: string }> = {
  monthly_standard: { amount: 2500, months: 1, label: "Monthly Standard" },
  quarterly_pro: { amount: 6500, months: 3, label: "Quarterly Pro" },
  annual_enterprise: { amount: 22000, months: 12, label: "Annual Enterprise" },
};

function normalizePaymentPhone(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  return isValidKenyanPhone(raw) ? requireKenyanPhoneNumber(raw) : null;
}

function sanitizeIdempotencyKey(req: Request, bodyKey: unknown): string | null {
  const headerKey = req.headers.get("idempotency-key")?.trim();
  const candidate =
    typeof bodyKey === "string" && bodyKey.trim().length > 0 ? bodyKey.trim() : headerKey;
  if (!candidate) return null;
  return IDEMPOTENCY_KEY_REGEX.test(candidate) ? candidate : null;
}

async function resolveServerPricing(
  supabaseAdmin: ReturnType<typeof createSupabaseAdmin>,
  companyId: string,
  requestedPlanCode: string
) {
  // Optional DB-backed pricing table override if present in your schema.
  const { data: planRow } = await supabaseAdmin
    .from("billing_plans")
    .select("code, name, amount_kes, duration_months, is_active")
    .eq("code", requestedPlanCode)
    .eq("is_active", true)
    .maybeSingle();

  if (planRow && Number(planRow.amount_kes) > 0) {
    return {
      planCode: String(planRow.code),
      label: String(planRow.name || requestedPlanCode),
      amount: Math.round(Number(planRow.amount_kes)),
      months: Math.max(1, Number(planRow.duration_months || 1)),
    };
  }

  const fallback = SERVER_PLAN_PRICES_KES[requestedPlanCode] ?? SERVER_PLAN_PRICES_KES.monthly_standard;

  // Keep companyId referenced so future per-tenant overrides can key on it cleanly.
  void companyId;

  return {
    planCode: requestedPlanCode in SERVER_PLAN_PRICES_KES ? requestedPlanCode : "monthly_standard",
    label: fallback.label,
    amount: fallback.amount,
    months: fallback.months,
  };
}

export async function POST(req: Request) {
  try {
    const { ctx } = await requireRequestAuth(req, {
      roles: ["company_admin", "super_admin"],
    });

    const rawBody = await req.json().catch(() => null);
    if (!rawBody || typeof rawBody !== "object") {
      return NextResponse.json({ error: "Invalid JSON request body." }, { status: 400 });
    }

    const body = rawBody as Record<string, unknown>;
    const companyId = typeof body.companyId === "string" ? body.companyId.trim() : "";
    if (!companyId || !isUuid(companyId)) {
      return NextResponse.json({ error: "Invalid company ID." }, { status: 400 });
    }

    assertCompanyAccess(ctx, companyId);

    const phoneNumber = normalizePaymentPhone(body.phoneNumber ?? body.phone);
    if (!phoneNumber) {
      return NextResponse.json(
        { error: "Enter a valid Kenyan M-Pesa phone number (2547XXXXXXXX or 2541XXXXXXXX)." },
        { status: 400 }
      );
    }

    const idempotencyKey = sanitizeIdempotencyKey(req, body.idempotencyKey);
    if (!idempotencyKey) {
      return NextResponse.json(
        { error: "Missing or invalid Idempotency-Key (8-128 alphanumeric characters)." },
        { status: 400 }
      );
    }

    const requestedPlan =
      typeof body.planCode === "string" && body.planCode.trim().length > 0
        ? body.planCode.trim()
        : "monthly_standard";

    const supabaseAdmin = createSupabaseAdmin();

    // Verify company exists and is not soft-deleted.
    const { data: company, error: companyError } = await supabaseAdmin
      .from("companies")
      .select("id, name, deleted_at")
      .eq("id", companyId)
      .is("deleted_at", null)
      .maybeSingle();

    if (companyError) throw companyError;
    if (!company) {
      return NextResponse.json({ error: "Company not found." }, { status: 404 });
    }

    // 1. Idempotency lookup: return existing paid or still-pending transaction.
    const { data: existingTx, error: existingError } = await supabaseAdmin
      .from("transactions")
      .select("id, status, amount, external_reference, provider_reference, checkout_request_id, created_at")
      .eq("company_id", companyId)
      .eq("provider", "payhero")
      .eq("idempotency_key", idempotencyKey)
      .maybeSingle();

    if (existingError) throw existingError;

    if (existingTx) {
      const txStatus = String(existingTx.status || "").toLowerCase();
      if (txStatus === "paid" || txStatus === "pending") {
        return NextResponse.json(
          {
            success: true,
            idempotent: true,
            transactionId: existingTx.id,
            status: existingTx.status,
            amount: existingTx.amount,
            reference:
              existingTx.provider_reference ||
              existingTx.checkout_request_id ||
              existingTx.external_reference,
            externalReference: existingTx.external_reference,
          },
          { status: 200 }
        );
      }
    }

    // 2. Server-derived pricing (never trust client-submitted amount).
    const pricing = await resolveServerPricing(supabaseAdmin, companyId, requestedPlan);

    const nonce = crypto.randomBytes(6).toString("hex");
    const externalReference = `KRB-${companyId}-${nonce}`;
    const nowIso = new Date().toISOString();

    // 3. Create pending transaction record before triggering STK push.
    const { data: createdTx, error: insertError } = await supabaseAdmin
      .from("transactions")
      .insert({
        company_id: companyId,
        provider: "payhero",
        currency: "KES",
        amount: pricing.amount,
        phone_number: phoneNumber,
        status: "pending",
        idempotency_key: idempotencyKey,
        external_reference: externalReference,
        plan_code: pricing.planCode,
        billing_months: pricing.months,
        initiated_by: ctx.userId ?? null,
        created_at: nowIso,
        updated_at: nowIso,
      })
      .select("id, status, amount, external_reference")
      .single();

    if (insertError) {
      // Unique index race fallback: another identical request just inserted.
      if (insertError.code === "23505") {
        const { data: racedTx } = await supabaseAdmin
          .from("transactions")
          .select("id, status, amount, external_reference, provider_reference")
          .eq("company_id", companyId)
          .eq("provider", "payhero")
          .eq("idempotency_key", idempotencyKey)
          .maybeSingle();

        if (racedTx) {
          return NextResponse.json(
            {
              success: true,
              idempotent: true,
              transactionId: racedTx.id,
              status: racedTx.status,
              amount: racedTx.amount,
              reference: racedTx.provider_reference || racedTx.external_reference,
              externalReference: racedTx.external_reference,
            },
            { status: 200 }
          );
        }
      }
      throw insertError;
    }

    const stkUrl =
      process.env.PAYHERO_STK_PUSH_URL || "https://backend.payhero.co.ke/api/v2/payments";
    const username = process.env.PAYHERO_API_USERNAME;
    const password = process.env.PAYHERO_API_PASSWORD;
    const basicEnv = process.env.PAYHERO_BASIC_AUTH;
    const authHeader = basicEnv
      ? basicEnv.startsWith("Basic ")
        ? basicEnv
        : `Basic ${basicEnv}`
      : username && password
        ? `Basic ${Buffer.from(`${username}:${password}`).toString("base64")}`
        : "";
    const channelId = process.env.PAYHERO_CHANNEL_ID;
    const appOrigin = process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, "") || "";
    const callbackUrl =
      process.env.PAYHERO_CALLBACK_URL || (appOrigin ? `${appOrigin}/api/payhero/callback` : "");
    const callbackSecret = process.env.PAYHERO_CALLBACK_SECRET;

    if (!stkUrl || !authHeader || !channelId || !callbackUrl) {
      await supabaseAdmin
        .from("transactions")
        .update({ status: "failed", updated_at: new Date().toISOString() })
        .eq("id", createdTx.id);

      return NextResponse.json(
        { error: "PayHero payment gateway is not configured on the server." },
        { status: 500 }
      );
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15_000);

    let providerJson: Record<string, unknown> = {};
    try {
      const stkRes = await fetch(stkUrl, {
        method: "POST",
        signal: controller.signal,
        headers: {
          "Content-Type": "application/json",
          Authorization: authHeader,
          ...(callbackSecret ? { "X-PayHero-Callback-Secret": callbackSecret } : {}),
        },
        body: JSON.stringify({
          amount: pricing.amount,
          phone_number: phoneNumber,
          channel_id: Number(channelId) || channelId,
          provider: "m-pesa",
          external_reference: externalReference,
          callback_url: callbackUrl,
          customer_name: company.name,
        }),
      });

      providerJson = (await stkRes.json().catch(() => ({}))) as Record<string, unknown>;

      if (!stkRes.ok) {
        await supabaseAdmin
          .from("transactions")
          .update({
            status: "failed",
            raw_callback_payload: providerJson,
            updated_at: new Date().toISOString(),
          })
          .eq("id", createdTx.id);

        return NextResponse.json(
          { error: "Failed to initiate M-Pesa prompt. Please try again." },
          { status: 502 }
        );
      }
    } finally {
      clearTimeout(timeout);
    }

    const providerReference = String(
      providerJson.CheckoutRequestID ??
        providerJson.reference ??
        providerJson.Reference ??
        externalReference
    );

    await supabaseAdmin
      .from("transactions")
      .update({
        provider_reference: providerReference,
        checkout_request_id: providerReference,
        tracking_id: providerReference,
        raw_callback_payload: providerJson,
        updated_at: new Date().toISOString(),
      })
      .eq("id", createdTx.id);

    return NextResponse.json(
      {
        success: true,
        idempotent: false,
        transactionId: createdTx.id,
        status: "pending",
        planCode: pricing.planCode,
        amount: pricing.amount,
        currency: "KES",
        reference: providerReference,
        externalReference,
      },
      { status: 201 }
    );
  } catch (error) {
    return apiErrorResponse(error, "Payment initiation failed.");
  }
}