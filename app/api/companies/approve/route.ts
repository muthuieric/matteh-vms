import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { sendWelcomeEmail } from "@/lib/email";

export async function POST(request: Request) {
  try {
    // 🚨 THE FIX: Initialize these INSIDE the POST function.
    // This forces Next.js to read your .env.local file at the exact moment the API is called, 
    // rather than at server boot time when the keys might be temporarily undefined.
    const supabaseAdmin = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!
    );

    const { companyId } = await request.json();

    // 1. Get the company details so we know who to email
    const { data: company, error: fetchError } = await supabaseAdmin
      .from("companies")
      .select("name, contact_email, contact_name")
      .eq("id", companyId)
      .single();

    if (fetchError || !company) throw new Error("Company not found");

    // 2. Calculate Trial Expiry (30 days from now)
    const expiryDate = new Date();
    expiryDate.setMonth(expiryDate.getMonth() + 1);

    // 3. Update the Database
    const { error: updateError } = await supabaseAdmin
      .from("companies")
      .update({ 
        subscription_status: 'trial', 
        is_locked: false, 
        subscription_ends_at: expiryDate.toISOString() 
      })
      .eq("id", companyId);

    if (updateError) throw updateError;

    // 4. Send the Welcome Email via Resend (only on approval)
    if (company.contact_email) {
      await sendWelcomeEmail({
        to: company.contact_email,
        contactName: company.contact_name || "Admin",
        companyName: company.name,
      });
    }

    return NextResponse.json({ success: true });

  } catch (error: any) {
    console.error("Approval Error:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
