import { NextResponse } from "next/server";
import { Resend } from "resend";
import { requireRequestAuth, assertCompanyAccess, apiErrorResponse } from "@/lib/api-auth";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { isUuid } from "@/lib/validation";

export async function POST(request: Request) {
  try {
    // Require authenticated staff; company ownership verified below.
    const { ctx, supabaseAdmin } = await requireRequestAuth(request, {
      roles: ["guard", "company_admin", "super_admin", "host"],
      requireCompany: true,
    });

    const body = await request.json().catch(() => null);
    const {
      hostEmail,
      hostName,
      visitorName,
      visitorPhone,
      companyName,
      purpose,
      visitorPhoto,
      bodyCompanyId,
    } = body;

    if (!hostEmail) {
      return NextResponse.json({ error: "No host email provided." }, { status: 400 });
    }

    const companyId = typeof bodyCompanyId === "string" ? bodyCompanyId : ctx.companyId;
    if (!isUuid(companyId)) {
      return NextResponse.json({ error: "Invalid company ID" }, { status: 400 });
    }
    assertCompanyAccess(ctx, companyId);

    // Verify company name matches the caller's company (defense in depth).
    const { data: company } = await supabaseAdmin
      .from("companies")
      .select("name")
      .eq("id", companyId)
      .maybeSingle();
    if (!company) {
      return NextResponse.json({ error: "Company not found" }, { status: 404 });
    }

    const requestUrl = new URL(request.url);
    const origin = requestUrl.origin;
    const confirmLink = `${origin}/${companyId}/host-confirm`;

    const resend = new Resend(process.env.RESEND_API_KEY!);
    const { data, error } = await resend.emails.send({
      from: "matteh-vms Security <onboarding@resend.dev>",
      to: [hostEmail],
      subject: `Arrival Alert: ${visitorName} is here to see you`,
      html: `
        <div style="font-family: Arial, sans-serif; padding: 20px; color: #333; max-width: 500px; margin: 0 auto; border: 1px solid #e4e4e7; border-radius: 12px;">
          <h2 style="color: #000; margin-top: 0;">Hello ${hostName || "Host"},</h2>
          <p>You have a visitor waiting at the security gate for <strong>${company.name}</strong>.</p>
          <div style="background: #f4f4f5; padding: 20px; border-radius: 8px; margin: 20px 0; border-left: 4px solid #2563eb;">
            ${visitorPhoto ? `<img src="${visitorPhoto}" alt="Visitor Photo" style="width: 80px; height: 80px; border-radius: 50%; object-fit: cover; margin-bottom: 15px; border: 2px solid #e4e4e7; display: block;" />` : ""}
            <p style="margin: 0 0 10px 0;"><strong>Visitor Name:</strong> ${visitorName}</p>
            <p style="margin: 0 0 10px 0;"><strong>Phone Number:</strong> ${visitorPhone || "Not provided"}</p>
            <p style="margin: 0 0 10px 0;"><strong>Stated Purpose:</strong> ${purpose}</p>
          </div>
          <div style="margin: 30px 0;">
            <p style="font-size: 14px; color: #52525b; margin-bottom: 10px;">When the visitor arrives, please ask them for the <strong>OTP code</strong> they received at the gate.</p>
            <p style="font-size: 14px; color: #52525b; margin-bottom: 5px;">Click the link below to enter their code and confirm their visit:</p>
            <a href="${confirmLink}" style="color: #2563eb; font-weight: bold; font-size: 16px; word-break: break-all;">
              Confirm Visit
            </a>
          </div>
          <p style="font-size: 12px; color: #71717a; margin-bottom: 0;">
            If you are not expecting this visitor, please contact security.
          </p>
        </div>
      `,
    });

    if (error) {
      return NextResponse.json({ error: "Failed to send notification email." }, { status: 500 });
    }

    await supabaseAdmin
      .from("audit_logs")
      .insert({
        company_id: companyId,
        actor_id: ctx.userId,
        actor_role: ctx.role,
        action: "HOST_NOTIFIED",
        resource_type: "notification",
        metadata: { host_email: hostEmail, visitor_name: visitorName },
      });

    return NextResponse.json({ success: true, data });
  } catch (error) {
    return apiErrorResponse(error, "Failed to send notification");
  }
}
