import { SupabaseClient } from "@supabase/supabase-js";
import { currentPeriodKey } from "@/lib/billing/server";

export async function incrementUsage(
  supabase: SupabaseClient,
  companyId: string
): Promise<void> {
  const periodKey = currentPeriodKey();
  const { data: existing } = await supabase
    .from("billing_usage")
    .select("id, visitor_count")
    .eq("company_id", companyId)
    .eq("period_key", periodKey)
    .maybeSingle();

  if (existing) {
    await supabase
      .from("billing_usage")
      .update({
        visitor_count: (existing.visitor_count || 0) + 1,
        updated_at: new Date().toISOString(),
      })
      .eq("id", existing.id);
  } else {
    await supabase.from("billing_usage").insert({
      company_id: companyId,
      period_key: periodKey,
      visitor_count: 1,
    });
  }
}