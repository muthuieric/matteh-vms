import { NextResponse } from "next/server";
import { ApiAuthError, apiErrorResponse } from "@/lib/api-auth";
import { distributedRateLimit } from "@/lib/rate-limit";
import { SmsConfigError, SmsDeliveryError } from "@/lib/sms";
import { requireGateStaff } from "@/lib/visitors/access";
import { sendVisitorCode } from "@/lib/visitors/service";

type Context = { params: Promise<{ id: string }> };

/** Texts a new entry code to the phone number on the visitor's record. */
export async function POST(request: Request, { params }: Context) {
  try {
    const { supabaseAdmin, companyId, visitorId, staff } = await requireGateStaff(request, params);

    const limits = await Promise.all([
      distributedRateLimit(`visitor-code:${visitorId}`, 3, 10 * 60_000),
      distributedRateLimit(`visitor-code-company:${companyId}`, 30, 60_000),
    ]);
    if (limits.some((limit) => !limit.allowed)) {
      throw new ApiAuthError("Too many codes were sent. Wait a few minutes and try again.", 429);
    }

    const sent = await sendVisitorCode(supabaseAdmin, companyId, visitorId, staff);
    return NextResponse.json({ success: true, ...sent });
  } catch (error) {
    if (error instanceof SmsConfigError || error instanceof SmsDeliveryError) {
      console.error("Visitor code SMS failed:", error.message);
      return NextResponse.json(
        { error: "The SMS could not be sent. Please try again." },
        { status: 502 }
      );
    }
    return apiErrorResponse(error, "The code could not be sent.");
  }
}
