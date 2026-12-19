import { NextResponse } from "next/server";
import { apiErrorResponse, requireRequestAuth } from "@/lib/api-auth";
import { distributedRateLimit, getClientIp } from "@/lib/rate-limit";
import { sendSms, SmsConfigError, SmsDeliveryError } from "@/lib/sms";

export async function POST(request: Request) {
  try {
    // Authenticated staff only — sending SMS is a paid action.
    await requireRequestAuth(request);

    const ip = getClientIp(request);
    const rate = await distributedRateLimit(`sms:${ip}`, 10, 60_000);
    if (!rate.allowed) {
      return NextResponse.json(
        { error: "Too many SMS requests. Try again later." },
        { status: 429 }
      );
    }

    const body = await request.json().catch(() => null);
    const phone = typeof body?.phone === "string" ? body.phone : "";
    const message = typeof body?.message === "string" ? body.message.trim() : "";

    if (!phone || !message) {
      return NextResponse.json(
        { error: "Phone and message are required" },
        { status: 400 }
      );
    }
    if (message.length > 480) {
      return NextResponse.json(
        { error: "Message is too long (max 480 characters)" },
        { status: 400 }
      );
    }

    const data = await sendSms(phone, message);
    return NextResponse.json({ success: true, data });
  } catch (error) {
    if (error instanceof SmsConfigError) {
      console.error("SMS not configured:", error.message);
      return NextResponse.json(
        { error: "SMS is not configured on the server." },
        { status: 500 }
      );
    }
    if (error instanceof SmsDeliveryError) {
      console.error("SMS delivery failed:", error.message);
      return NextResponse.json({ error: error.message }, { status: 502 });
    }
    // Invalid phone format from sendSms validation
    if (error instanceof Error && error.message.startsWith("Invalid phone number")) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    return apiErrorResponse(error, "Failed to send SMS");
  }
}
