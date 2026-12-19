import { requireKenyanPhoneNumber } from "@/lib/validation";

const ONFON_SMS_URL = "https://api.onfonmedia.co.ke/v1/sms/SendBulkSMS";
const SMS_TIMEOUT_MS = 10_000;

/** SMS provider is not configured on the server (missing env vars). */
export class SmsConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SmsConfigError";
  }
}

/** SMS provider could not be reached or rejected the request. */
export class SmsDeliveryError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SmsDeliveryError";
  }
}

export function formatKenyanMsisdn(rawPhone: string): string {
  return requireKenyanPhoneNumber(rawPhone);
}

export async function sendSms(
  phone: string,
  message: string
): Promise<Record<string, unknown> | null> {
  const accessKey = process.env.ONFON_ACCESS_KEY?.trim() || "";
  const clientId = process.env.ONFON_CLIENT_ID?.trim() || "";
  const apiKey = process.env.ONFON_API_KEY?.trim() || "";
  const senderId = process.env.ONFON_SENDER_ID?.trim() || "";

  if (
    !accessKey ||
    !clientId ||
    !apiKey ||
    !senderId ||
    apiKey === "PASTE_YOUR_API_KEY_HERE"
  ) {
    throw new SmsConfigError(
      "SMS is not configured. Set ONFON_ACCESS_KEY, ONFON_CLIENT_ID, ONFON_API_KEY, and ONFON_SENDER_ID."
    );
  }

  const msisdn = formatKenyanMsisdn(String(phone));
  const payload = {
    SenderId: senderId,
    MessageParameters: [
      {
        Number: msisdn,
        Text: String(message).slice(0, 480),
      },
    ],
    ApiKey: apiKey,
    ClientId: clientId,
  };

  let res: Response;
  try {
    res = await fetch(ONFON_SMS_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        AccessKey: accessKey,
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(SMS_TIMEOUT_MS),
    });
  } catch (err) {
    const timedOut =
      err instanceof Error && (err.name === "TimeoutError" || err.name === "AbortError");
    throw new SmsDeliveryError(
      timedOut
        ? "SMS gateway did not respond in time. Please try again."
        : "Could not reach the SMS gateway. Please try again."
    );
  }

  const rawBody = await res.text();
  let data: Record<string, unknown> | null = null;
  try {
    data = rawBody ? (JSON.parse(rawBody) as Record<string, unknown>) : null;
  } catch {
    data = null;
  }

  if (!res.ok || data?.ErrorCode !== 0) {
    throw new SmsDeliveryError(
      (typeof data?.ErrorDescription === "string" && data.ErrorDescription) ||
        (typeof data?.Message === "string" && data.Message) ||
        `Onfon SMS gateway returned status ${res.status}`
    );
  }

  return data;
}
