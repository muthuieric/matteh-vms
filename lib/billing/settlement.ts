import crypto from "crypto";
import { SupabaseClient } from "@supabase/supabase-js";
import type { PaymentStatus } from "@/lib/billing/types";
import {
  getPayHeroAmount,
  getPayHeroExternalReference,
  getPayHeroReceipt,
  getPayHeroReferences,
  getPayHeroTransactionStatus,
  normalizePayHeroStatus,
} from "@/lib/payhero";

export const SETTLEMENT_COLUMNS =
  "id, company_id, status, provider_reference, checkout_request_id, external_reference";

export type SettlementTx = {
  id: string;
  company_id: string;
  status: PaymentStatus;
  provider_reference: string | null;
  checkout_request_id: string | null;
  external_reference: string | null;
};

// The database refused to credit and changed nothing. The payment stays open for a later
// check, and the error is logged for a person to look at.
const REFUSED_OUTCOMES = [
  "reference_missing",
  "reference_mismatch",
  "amount_missing",
  "duplicate_reference",
];

export type SettlementResult = { status: PaymentStatus; outcome: string };

export function hashCallbackToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

/**
 * Asks PayHero for the real state of a payment and applies it. The callback, status and
 * recheck routes all use this. A paid or reversed result goes through the database
 * functions in 0015; nothing else changes a company's subscription, balance or lock.
 */
export async function settlePayHeroTransaction(
  supabase: SupabaseClient,
  tx: SettlementTx,
  opts: { source: "callback" | "status" | "recheck"; actorId?: string | null }
): Promise<SettlementResult> {
  // If the initiation request timed out we never learned PayHero's reference, and our
  // own external reference is the only one left to try.
  const reference = tx.provider_reference || tx.external_reference;
  if (!reference) throw new Error("Transaction has no reference to look up.");

  const data = await getPayHeroTransactionStatus(reference);
  const status = normalizePayHeroStatus(data);
  const refs = getPayHeroReferences(data);

  if (
    refs.checkoutRequestId &&
    tx.checkout_request_id &&
    refs.checkoutRequestId !== tx.checkout_request_id
  ) {
    throw new Error("PayHero returned a different payment for this reference.");
  }
  const externalReference = getPayHeroExternalReference(data);
  const final = status === "paid" || status === "reversed";
  if ((externalReference || final) && externalReference !== tx.external_reference) {
    throw new Error("PayHero's answer does not carry this payment's external reference.");
  }

  if (final) {
    const { data: result, error } =
      status === "paid"
        ? await supabase.rpc("mark_payhero_payment_paid", {
            p_transaction_id: tx.id,
            p_source: opts.source,
            p_provider_amount: getPayHeroAmount(data),
            p_receipt: getPayHeroReceipt(data),
            p_payload: data,
            p_actor_id: opts.actorId ?? null,
          })
        : await supabase.rpc("reverse_payhero_payment", {
            p_transaction_id: tx.id,
            p_source: opts.source,
            p_payload: data,
            p_actor_id: opts.actorId ?? null,
          });
    if (error) throw error;
    const outcome = String(result?.outcome ?? "unknown");
    if (!result?.status || REFUSED_OUTCOMES.includes(outcome)) {
      throw new Error(`Payment could not be settled: ${outcome}`);
    }
    return { status: result.status as PaymentStatus, outcome };
  }

  if (status === "failed" || status === "cancelled") {
    // Only from pending: a paid or reversed row is never changed here.
    const { data: rows, error } = await supabase
      .from("transactions")
      .update({ status, raw_callback_payload: data, updated_at: new Date().toISOString() })
      .eq("id", tx.id)
      .eq("status", "pending")
      .select("id");
    if (error) throw error;
    if (!rows?.length) return { status: tx.status, outcome: "unchanged" };
    return { status, outcome: status };
  }

  return { status: tx.status, outcome: "unchanged" };
}
