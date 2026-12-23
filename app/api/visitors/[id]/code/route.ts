import { NextResponse } from "next/server";
import { apiErrorResponse } from "@/lib/api-auth";
import { SmsConfigError, SmsDeliveryError } from "@/lib/sms";
import { requireGateStaff } from "@/lib/visitors/access";
import { sendVisitorCode } from "@/lib/visitors/service";
import { RESEND_COOLDOWN_SECONDS } from "@/lib/visitors/types";

type Context = { params: Promise<{ id: string }> };

/** Texts a new entry code to the phone number on the visitor's record. */
export async function POST(request: Request, { params }: Context) {
  try {
    const { supabaseAdmin, companyId, visitorId, staff } = await requireGateStaff(request, params);
    const sent = await sendVisitorCode(supabaseAdmin, companyId, visitorId, staff);
    return NextResponse.json({
      success: true,
      ...sent,
      resendAfter: RESEND_COOLDOWN_SECONDS,
    });
  } catch (error) {
    if (error instanceof SmsConfigError || error instanceof SmsDeliveryError) {
      console.error("Visitor code SMS failed:", error.message);
      return NextResponse.json(
        {
          error: "The SMS could not be sent. Please try again.",
          resendAfter: RESEND_COOLDOWN_SECONDS,
        },
        { status: 502 }
      );
    }
    return apiErrorResponse(error, "The code could not be sent.");
  }
}
