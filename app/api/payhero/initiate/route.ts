import crypto from "crypto";
import { NextResponse } from "next/server";
import { requireRequestAuth, assertCompanyAccess, apiErrorResponse } from "@/lib/api-auth";
import { BillingQuoteError, computeBillingQuote } from "@/lib/billing/server";
import {
  hashCallbackToken,
  settlePayHeroTransaction,
  SETTLEMENT_COLUMNS,
  type SettlementTx,
} from "@/lib/billing/settlement";
import type { BillingQuote } from "@/lib/billing/types";
import { getPayHeroReferences, initiatePayHeroPayment, PayHeroRequestError } from "@/lib/payhero";
import { isUuid, isValidKenyanPhone, requireKenyanPhoneNumber } from "@/lib/validation";

const IDEMPOTENCY_KEY_REGEX = /^[A-Za-z0-9._-]{8,128}$/;
// A repeated key answers with the same payment for this long while it is still pending.
// open_payhero_payment has its own, shorter limit on new prompts.
const PENDING_TTL_MS = 10 * 60 * 1000;

const TX_COLUMNS = `${SETTLEMENT_COLUMNS}, amount, created_at`;
type InitiatedTx = SettlementTx & { amount: number; created_at: string };

function callbackUrlFor(token: string): string | null {
  const origin = process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, "");
  const base = process.env.PAYHERO_CALLBACK_URL || (origin ? `${origin}/api/payhero/callback` : "");
  if (!base) return null;
  const url = new URL(base);
  url.searchParams.set("token", token);
  return url.toString();
}

function publicReference(tx: SettlementTx): string | null {
  return tx.checkout_request_id || tx.provider_reference || tx.external_reference;
}

/** The customer approves the amount on screen. If it moved, show it again first. */
function quoteChanged(quote: BillingQuote) {
  return NextResponse.json(
    {
      error: `The amount due is now KES ${quote.amount.toLocaleString("en-KE")}. Check it and pay again.`,
      code: "quote_changed",
      quote,
    },
    { status: 409 }
  );
}

export async function POST(req: Request) {
  try {
    const { ctx, supabaseAdmin } = await requireRequestAuth(req, {
      allowLockedCompany: true,
      roles: ["company_admin", "super_admin"],
    });

    const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body || typeof body !== "object") {
      return NextResponse.json({ error: "Invalid JSON request body." }, { status: 400 });
    }

    const companyId = body.companyId;
    if (!isUuid(companyId)) {
      return NextResponse.json({ error: "Invalid company ID." }, { status: 400 });
    }
    assertCompanyAccess(ctx, companyId);

    const rawPhone = body.phoneNumber;
    if (typeof rawPhone !== "string" || !isValidKenyanPhone(rawPhone)) {
      return NextResponse.json(
        { error: "Enter a valid Kenyan M-Pesa phone number (2547XXXXXXXX or 2541XXXXXXXX)." },
        { status: 400 }
      );
    }
    const phoneNumber = requireKenyanPhoneNumber(rawPhone);

    const rawKey = body.idempotencyKey ?? req.headers.get("idempotency-key");
    const idempotencyKey = typeof rawKey === "string" ? rawKey.trim() : "";
    if (!IDEMPOTENCY_KEY_REGEX.test(idempotencyKey)) {
      return NextResponse.json(
        { error: "Missing or invalid Idempotency-Key (8-128 alphanumeric characters)." },
        { status: 400 }
      );
    }

    const { data: company, error: companyError } = await supabaseAdmin
      .from("companies")
      .select("id, name, subscription_status")
      .eq("id", companyId)
      .is("deleted_at", null)
      .maybeSingle();
    if (companyError) throw companyError;
    if (!company) return NextResponse.json({ error: "Company not found." }, { status: 404 });
    if (company.subscription_status === "pending_approval") {
      return NextResponse.json(
        { error: "This company is still waiting for approval. No payment is due yet." },
        { status: 409 }
      );
    }

    /** Answers a repeated key: the same payment while it is open, a clear "finished" after. */
    const answerExisting = async (existing: InitiatedTx) => {
      let status = existing.status;
      if (status === "pending") {
        try {
          ({ status } = await settlePayHeroTransaction(supabaseAdmin, existing, {
            source: "status",
            actorId: ctx.userId,
          }));
        } catch (lookupError) {
          console.warn("PayHero lookup for a repeated payment request failed:", lookupError);
        }
      }
      const expired = Date.now() - Date.parse(existing.created_at) > PENDING_TTL_MS;
      if (status === "paid" || (status === "pending" && !expired)) {
        return NextResponse.json({
          success: true,
          idempotent: true,
          transactionId: existing.id,
          status,
          amount: Number(existing.amount),
          reference: publicReference(existing),
        });
      }
      return NextResponse.json(
        {
          error: "That payment attempt has ended. Start a new one.",
          code: "payment_finished",
          status,
        },
        { status: 409 }
      );
    };

    const findByKey = async () => {
      const { data, error } = await supabaseAdmin
        .from("transactions")
        .select(TX_COLUMNS)
        .eq("company_id", companyId)
        .eq("provider", "payhero")
        .eq("idempotency_key", idempotencyKey)
        .maybeSingle();
      if (error) throw error;
      return data as InitiatedTx | null;
    };

    const existing = await findByKey();
    if (existing) return await answerExisting(existing);

    const planCode = typeof body.planCode === "string" ? body.planCode.trim() : "";
    const { quote, settles, companyVersion } = await computeBillingQuote(supabaseAdmin, companyId, {
      planCode: planCode || null,
    });
    if (quote.amount <= 0) {
      return NextResponse.json({ error: "Nothing is due.", code: "nothing_due", quote }, { status: 409 });
    }
    if (body.expectedAmount !== quote.amount) return quoteChanged(quote);

    const channelId = process.env.PAYHERO_CHANNEL_ID;
    const callbackToken = crypto.randomBytes(32).toString("base64url");
    const callbackUrl = callbackUrlFor(callbackToken);
    if (!channelId || !callbackUrl) {
      console.error("PayHero is not configured: PAYHERO_CHANNEL_ID and NEXT_PUBLIC_APP_URL are required.");
      return NextResponse.json(
        { error: "PayHero payment gateway is not configured on the server." },
        { status: 500 }
      );
    }

    const externalReference = `KRB-${companyId}-${crypto.randomBytes(6).toString("hex")}`;
    // Checks for an open prompt and saves the payment in one step, one request at a time per
    // company, so parallel tabs cannot each send a prompt.
    const { data: opened, error: openError } = await supabaseAdmin.rpc("open_payhero_payment", {
      p_company_id: companyId,
      p_expected_version: companyVersion,
      p_payment: {
        currency: quote.currency,
        amount: quote.amount,
        base_price: quote.basePrice,
        arrears_amount: quote.arrears,
        settles_transaction_ids: settles,
        visitor_count: quote.visitorCount,
        included_visitors: quote.includedVisitors,
        extra_visitors: quote.extraVisitors,
        extra_visitor_rate: quote.unitRate,
        extra_visitor_charges: quote.extraCharges,
        plan_code: quote.planCode,
        plan_name: quote.planName,
        billing_months: quote.months,
        phone_number: phoneNumber,
        idempotency_key: idempotencyKey,
        external_reference: externalReference,
        callback_token_hash: hashCallbackToken(callbackToken),
        initiated_by: ctx.userId,
        // The next bill counts usage from this moment.
        created_at: quote.quotedAt,
      },
    });
    if (openError) throw openError;

    if (opened?.outcome === "existing") {
      const raced = await findByKey();
      if (raced) return await answerExisting(raced);
    }
    if (opened?.outcome === "in_progress") {
      return NextResponse.json(
        {
          error: "An M-Pesa prompt was sent moments ago. Complete it, or wait two minutes and try again.",
          code: "payment_in_progress",
        },
        { status: 409 }
      );
    }
    if (opened?.outcome === "stale_quote") {
      const latest = await computeBillingQuote(supabaseAdmin, companyId, {
        planCode: planCode || null,
      });
      return quoteChanged(latest.quote);
    }
    if (opened?.outcome !== "created") {
      throw new Error(`Payment could not be opened: ${opened?.outcome ?? "no answer"}`);
    }
    const transactionId: string = opened.transaction_id;

    let providerData: Record<string, unknown>;
    try {
      providerData = await initiatePayHeroPayment({
        amount: quote.amount,
        phoneNumber,
        channelId,
        externalReference,
        callbackUrl,
        customerName: company.name,
      });
    } catch (providerError) {
      console.error("PayHero initiation failed:", { transactionId, providerError });
      // A 4xx answer is a definite refusal. A timeout or 5xx is not: the prompt may have
      // been sent, so the row stays pending for the callback or a recheck.
      if (providerError instanceof PayHeroRequestError && providerError.status < 500) {
        const { error: failError } = await supabaseAdmin
          .from("transactions")
          .update({
            status: "failed",
            failure_reason: "initiation_rejected",
            updated_at: new Date().toISOString(),
          })
          .eq("id", transactionId)
          .eq("status", "pending");
        if (failError) throw failError;
        return NextResponse.json(
          { error: "Failed to initiate M-Pesa prompt. Please try again." },
          { status: 502 }
        );
      }
      return NextResponse.json(
        {
          error: "M-Pesa did not answer in time. If a prompt appears on your phone, you can complete it.",
          code: "provider_timeout",
        },
        { status: 504 }
      );
    }

    const refs = getPayHeroReferences(providerData);
    const { error: updateError } = await supabaseAdmin
      .from("transactions")
      .update({
        provider_reference: refs.providerReference,
        checkout_request_id: refs.checkoutRequestId,
        tracking_id: refs.checkoutRequestId || refs.providerReference || externalReference,
        raw_initiate_response: providerData,
        updated_at: new Date().toISOString(),
      })
      .eq("id", transactionId);
    if (updateError) throw updateError;

    return NextResponse.json(
      {
        success: true,
        idempotent: false,
        transactionId,
        status: "pending",
        amount: quote.amount,
        reference: refs.checkoutRequestId || refs.providerReference || externalReference,
      },
      { status: 201 }
    );
  } catch (error) {
    if (error instanceof BillingQuoteError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    return apiErrorResponse(error, "Payment initiation failed.");
  }
}
