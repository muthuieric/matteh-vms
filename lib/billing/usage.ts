import { SupabaseClient } from "@supabase/supabase-js";
import { currentPeriodKey } from "@/lib/billing/server";

export async function incrementUsage(
  supabase: SupabaseClient,
  companyId: string
): Promise<void> {
  const periodKey = currentPeriodKey();
  const maxRetries = 3;

  for (let attempt = 0; attempt < maxRetries; attempt++) {
    const { data: existing } = await supabase
      .from("billing_usage")
      .select("id, visitor_count")
      .eq("company_id", companyId)
      .eq("period_key", periodKey)
      .maybeSingle();

    if (existing) {
      const { data: updated, error } = await supabase
        .from("billing_usage")
        .update({
          visitor_count: (existing.visitor_count || 0) + 1,
          updated_at: new Date().toISOString(),
        })
        .eq("id", existing.id)
        .eq("visitor_count", existing.visitor_count || 0)
        .select();

      if (!error && updated?.length > 0) return;
      // Row was concurrently modified; retry with fresh read
      continue;
    }

    const { error } = await supabase.from("billing_usage").insert({
      company_id: companyId,
      period_key: periodKey,
      visitor_count: 1,
    });

    if (!error) return;
    // Unique constraint may have been hit by a concurrent insert; retry
    continue;
  }

  // Exhausted retries; attempt one final best-effort update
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
  }
}