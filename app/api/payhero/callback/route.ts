import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import {
  hashCallbackToken,
  settlePayHeroTransaction,
  SETTLEMENT_COLUMNS,
  type SettlementTx,
} from "@/lib/billing/settlement";

/**
 * PayHero callback. The request is only a hint that something changed.
 *
 * PayHero documents no callback signature, so each payment has its own random token in
 * its callback URL. The body is deliberately ignored: the status and amount come from
 * PayHero's status API, so a forged body cannot mark anything as paid.
 */
export async function POST(req: Request) {
  try {
    const token = new URL(req.url).searchParams.get("token") || "";
    if (!/^[A-Za-z0-9_-]{43}$/.test(token)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const supabaseAdmin = getSupabaseAdmin();
    const { data: tx, error } = await supabaseAdmin
      .from("transactions")
      .select(SETTLEMENT_COLUMNS)
      .eq("callback_token_hash", hashCallbackToken(token))
      .maybeSingle();
    if (error) throw error;
    if (!tx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const result = await settlePayHeroTransaction(supabaseAdmin, tx as SettlementTx, {
      source: "callback",
    });
    return NextResponse.json({ success: true, status: result.status });
  } catch (error) {
    // A non-2xx answer lets PayHero retry. The billing page also polls the status.
    console.error("PayHero callback could not be settled:", error);
    return NextResponse.json({ error: "Callback could not be processed." }, { status: 503 });
  }
}
