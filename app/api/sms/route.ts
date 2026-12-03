import { NextResponse } from "next/server";

// --- Onfon Media Bulk SMS Integration ---
// Portal: https://portal.onfonmedia.co.ke/
// Docs:   https://docs.onfonmedia.co.ke/rest/sms/

const ONFON_SMS_URL = "https://api.onfonmedia.co.ke/v1/sms/SendBulkSMS";

function formatKenyanMsisdn(rawPhone: string): string {
  const digits = rawPhone.replace(/[\s\-()+]/g, "");
  if (digits.startsWith("0")) {
    return "254" + digits.substring(1);
  }
  return digits;
}

export async function POST(request: Request) {
  try {
    const accessKey = process.env.ONFON_ACCESS_KEY?.trim() || "";
    const clientId = process.env.ONFON_CLIENT_ID?.trim() || "";
    const apiKey = process.env.ONFON_API_KEY?.trim() || "";
    const senderId = process.env.ONFON_SENDER_ID?.trim() || "";

    if (!accessKey || !clientId || !apiKey || !senderId || apiKey === "PASTE_YOUR_API_KEY_HERE") {
      throw new Error(
        "Missing Onfon Media credentials. Set ONFON_ACCESS_KEY, ONFON_CLIENT_ID, ONFON_API_KEY, and ONFON_SENDER_ID in .env.local"
      );
    }

    const { phone, message } = await request.json();

    if (!phone || !message) {
      return NextResponse.json(
        { error: "Phone and message are required" },
        { status: 400 }
      );
    }

    const msisdn = formatKenyanMsisdn(String(phone));

    const payload = {
      SenderId: senderId,
      MessageParameters: [
        {
          Number: msisdn,
          Text: String(message),
        },
      ],
      ApiKey: apiKey,
      ClientId: clientId,
    };

    const res = await fetch(ONFON_SMS_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        AccessKey: accessKey,
      },
      body: JSON.stringify(payload),
    });

    const rawBody = await res.text();
    let data: Record<string, unknown> | null = null;
    try {
      data = rawBody ? JSON.parse(rawBody) : null;
    } catch {
      data = null;
    }

    if (!res.ok || data?.ErrorCode !== 0) {
      throw new Error(
        (typeof data?.ErrorDescription === "string" && data.ErrorDescription) ||
          (typeof data?.Message === "string" && data.Message) ||
          `Onfon SMS gateway returned status ${res.status}${rawBody ? `: ${rawBody}` : ""}`
      );
    }

    return NextResponse.json({ success: true, data });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Unknown error";
    console.error("SMS Error:", message);
    return NextResponse.json(
      { error: "Failed to send SMS", details: message },
      { status: 500 }
    );
  }
}