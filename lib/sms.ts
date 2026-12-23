import https from "node:https";
import { requireKenyanPhoneNumber } from "@/lib/validation";

const ONFON_SMS_URL = "https://api.onfonmedia.co.ke/v1/sms/SendBulkSMS";
const SMS_TIMEOUT_MS = 5_000;

// Keeps the connection open between messages, which saves a new TLS handshake.
const smsAgent = new https.Agent({ keepAlive: true, maxSockets: 20 });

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

/** Onfon takes the E.164 number without its plus sign: 2547XXXXXXXX. */
export function formatKenyanMsisdn(rawPhone: string): string {
  return requireKenyanPhoneNumber(rawPhone);
}

function postOnce(
  body: string,
  accessKey: string,
  signal: AbortSignal
): Promise<{ status: number; body: string }> {
  return new Promise((resolve, reject) => {
    const request = https.request(
      ONFON_SMS_URL,
      {
        method: "POST",
        agent: smsAgent,
        signal,
        headers: {
          "Content-Type": "application/json",
          "Content-Length": Buffer.byteLength(body),
          AccessKey: accessKey,
        },
      },
      (response) => {
        let text = "";
        response.setEncoding("utf8");
        response.on("data", (chunk: string) => (text += chunk));
        response.on("end", () => resolve({ status: response.statusCode ?? 0, body: text }));
        response.on("error", reject);
      }
    );
    request.on("error", (error: NodeJS.ErrnoException) => {
      // The gateway closed the idle connection just as it was reused.
      if (request.reusedSocket && error.code === "ECONNRESET" && !signal.aborted) {
        postOnce(body, accessKey, signal).then(resolve, reject);
      } else {
        reject(error);
      }
    });
    request.end(body);
  });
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

  const signal = AbortSignal.timeout(SMS_TIMEOUT_MS);
  let res: { status: number; body: string };
  try {
    res = await postOnce(JSON.stringify(payload), accessKey, signal);
  } catch {
    throw new SmsDeliveryError(
      signal.aborted
        ? "SMS gateway did not respond in time. Please try again."
        : "Could not reach the SMS gateway. Please try again."
    );
  }

  let data: Record<string, unknown> | null = null;
  try {
    data = res.body ? (JSON.parse(res.body) as Record<string, unknown>) : null;
  } catch {
    data = null;
  }

  if (res.status < 200 || res.status > 299 || data?.ErrorCode !== 0) {
    throw new SmsDeliveryError(
      (typeof data?.ErrorDescription === "string" && data.ErrorDescription) ||
        (typeof data?.Message === "string" && data.Message) ||
        `Onfon SMS gateway returned status ${res.status}`
    );
  }

  return data;
}
