import { NextResponse } from "next/server";
import {
  createSupabaseAdmin,
  markCompanyPaymentSuccessful,
  reconcileCompanyBilling,
} from "@/lib/billing/server";
import { getPayHeroTransactionStatus, normalizePayHeroProviderStatus } from "@/lib/payhero";
import { requireRequestAuth, assertCompanyAccess, apiErrorResponse } from "@/lib/api-auth";
import {
  isUuid,
  safeNumber,
  SAFE_REF_REGEX,
  sanitizeSafeReference,
} from "@/lib/validation";

export const dynamic = "force-dynamic";

type TxRow = {
  id: string;
  company_id: string;
  amount: number;
  status: string;
  paid_at: string | null;
  reversed_at: string | null;
  provider_reference: string | null;
  checkout_request_id: string | null;
  tracking_id: string | null;
  external_reference: string | null;
};

function getStatusReference(tx: TxRow): string | null {
  return (
    tx.checkout_request_id ||
    tx.provider_reference ||
    tx.tracking_id ||
    tx.external_reference ||
    null
  );
}

async function recheckTransaction(
  supabaseAdmin: ReturnType<typeof createSupabaseAdmin>,
  tx: TxRow,
  nowIso: string
): Promise<"paid" | "reversed" | "failed" | "pending" | "skipped"> {
  const reference = sanitizeSafeReference(getStatusReference(tx));
  if (!reference) return "skipped";

  const currentStatus = String(tx.status || "").toLowerCase();
  if (currentStatus === "paid") return "paid";

  const statusData = await getPayHeroTransactionStatus(reference);
  const normalizedStatus = normalizePayHeroProviderStatus(statusData);
  const expectedAmount = Number(tx.amount || 0);
  const rawAmount = statusData.Amount ?? statusData.amount;
  const providerAmount = safeNumber(rawAmount, expectedAmount);

  if (normalizedStatus === "paid" && Math.round(providerAmount) !== Math.round(expectedAmount)) {
    await supabaseAdmin
      .from("transactions")
      .update({
        status: "failed",
        raw_callback_payload: statusData,
        updated_at: nowIso,
      })
      .eq("id", tx.id)
      .neq("status", "paid");
    await reconcileCompanyBilling(tx.company_id);
    return "failed";
  }

  if (normalizedStatus === "paid") {
    const paidAt = tx.paid_at || nowIso;
    const { data: claimed, error: claimError } = await supabaseAdmin
      .from("transactions")
      .update({
        status: "paid",
        raw_callback_payload: statusData,
        updated_at: nowIso,
        paid_at: paidAt,
      })
      .eq("id", tx.id)
      .neq("status", "paid")
      .select("id");

    if (claimError) throw claimError;

    if (claimed && claimed.length > 0) {
      const paidPeriod = await markCompanyPaymentSuccessful(tx.company_id, paidAt, expectedAmount);
      if (paidPeriod) {
        await supabaseAdmin
          .from("transactions")
          .update({
            billing_period_key: paidPeriod.periodKey,
            billing_period_start: paidPeriod.periodStart,
            billing_period_end: paidPeriod.periodEnd,
            current_balance: 0,
          })
          .eq("id", tx.id);
      }
    }
    return "paid";
  }

  await supabaseAdmin
    .from("transactions")
    .update({
      status: normalizedStatus,
      raw_callback_payload: statusData,
      updated_at: nowIso,
      reversed_at: normalizedStatus === "reversed" ? nowIso : tx.reversed_at,
    })
    .eq("id", tx.id)
    .neq("status", "paid");

  await reconcileCompanyBilling(tx.company_id);
  if (normalizedStatus === "reversed") return "reversed";
  if (normalizedStatus === "failed" || normalizedStatus === "cancelled") return "failed";
  return "pending";
}

async function handleRecheck(request: Request, referenceArg: string, companyIdArg: string) {
  const { ctx } = await requireRequestAuth(request, {
    roles: ["company_admin", "super_admin"],
  });

  if (referenceArg && !SAFE_REF_REGEX.test(referenceArg)) {
    return NextResponse.json({ error: "Invalid transaction reference." }, { status: 400 });
  }
  if (companyIdArg && !isUuid(companyIdArg)) {
    return NextResponse.json({ error: "Invalid company ID." }, { status: 400 });
  }

  const targetCompanyId =
    companyIdArg || (ctx.role === "super_admin" ? "" : ctx.companyId || "");

  if (targetCompanyId) {
    assertCompanyAccess(ctx, targetCompanyId);
  } else if (ctx.role !== "super_admin") {
    return NextResponse.json({ error: "Company context is required." }, { status: 403 });
  }

  const supabaseAdmin = createSupabaseAdmin();
  const now = new Date();
  const nowIso = now.toISOString();
  const since = new Date(now.getTime() - 48 * 60 * 60 * 1000).toISOString();

  let query = supabaseAdmin
    .from("transactions")
    .select(
      "id, company_id, amount, status, paid_at, reversed_at, provider_reference, checkout_request_id, tracking_id, external_reference"
    )
    .eq("provider", "payhero")
    .order("created_at", { ascending: false });

  if (referenceArg) {
    query = query
      .or(
        `provider_reference.eq.${referenceArg},checkout_request_id.eq.${referenceArg},tracking_id.eq.${referenceArg},external_reference.eq.${referenceArg}`
      )
      .limit(1);
  } else {
    query = query.in("status", ["pending"]).gte("created_at", since).limit(50);
  }

  if (targetCompanyId) {
    query = query.eq("company_id", targetCompanyId);
  }

  const { data: transactions, error } = await query;
  if (error) throw error;

  if (referenceArg && (!transactions || transactions.length === 0)) {
    return NextResponse.json({ error: "Transaction not found." }, { status: 404 });
  }

  const results = {
    checked: 0,
    paid: 0,
    reversed: 0,
    failed: 0,
    pending: 0,
    errors: 0,
  };

  for (const tx of (transactions || []) as TxRow[]) {
    assertCompanyAccess(ctx, tx.company_id);
    results.checked += 1;
    try {
      const outcome = await recheckTransaction(supabaseAdmin, tx, nowIso);
      if (outcome === "paid") results.paid += 1;
      else if (outcome === "reversed") results.reversed += 1;
      else if (outcome === "failed") results.failed += 1;
      else if (outcome === "pending") results.pending += 1;
    } catch (err) {
      results.errors += 1;
      console.error("PayHero recheck failed:", { transactionId: tx.id, error: err });
    }
  }

  return NextResponse.json({ success: true, ...results });
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const reference = sanitizeSafeReference(searchParams.get("reference"));
    const rawRef = searchParams.get("reference");
    if (rawRef && !reference) {
      return NextResponse.json({ error: "Invalid transaction reference." }, { status: 400 });
    }
    const companyId = (searchParams.get("companyId") || "").trim();
    return await handleRecheck(request, reference, companyId);
  } catch (error) {
    return apiErrorResponse(error, "PayHero recheck failed.");
  }
}

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const rawRef = typeof body.reference === "string" ? body.reference.trim() : "";
    const reference = rawRef ? sanitizeSafeReference(rawRef) : "";
    if (rawRef && !reference) {
      return NextResponse.json({ error: "Invalid transaction reference." }, { status: 400 });
    }
    const companyId = typeof body.companyId === "string" ? body.companyId.trim() : "";
    return await handleRecheck(request, reference, companyId);
  } catch (error) {
    return apiErrorResponse(error, "PayHero recheck failed.");
  }
}
