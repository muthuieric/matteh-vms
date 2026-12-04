import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { getAuthContextFromToken, getBearerToken } from "@/lib/api-auth";
import { rateLimit, getClientIp } from "@/lib/rate-limit";

const ONFON_SMS_URL = "https://api.onfonmedia.co.ke/v1/sms/SendBulkSMS";

function formatKenyanMsisdn(rawPhone: string): string {
  const digits = rawPhone.replace(/[\s\-()+]/g, "");
  if (digits.startsWith("0")) {
    return "254" + digits.substring(1);
  }
  return digits;
}

async function authedSupabase(request: Request): Promise<{ supabase: any } | { error: string; status: number }> {
  const token = getBearerToken(request);
  if (!token) {
    return { error: "Missing Authorization header", status: 401 };
  }
  const supabaseAdmin = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );
  const ctx = await getAuthContextFromToken(supabaseAdmin, token);
  if (!ctx) {
    return { error: "Unauthorized", status: 401 };
  }
  return { supabase: supabaseAdmin };
}

export async function POST(request: Request) {
  try {
    // Rate limit per IP
    const ip = getClientIp(request);
    const rate = rateLimit(`sms:${ip}`, 10, 60_000);
    if (!rate.allowed) {
      return NextResponse.json(
        { error: "Too many SMS requests. Try again later." },
        { status: 429 }
      );
    }

    const auth = await authedSupabase(request);
    if ("error" in auth) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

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
      { error: message || "Failed to send SMS" },
      { status: 500 }
    );
  }
}