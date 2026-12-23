import type { PaymentStatus } from "@/lib/billing/types";

export type PayHeroInitiatePaymentInput = {
  amount: number;
  phoneNumber: string;
  channelId: string;
  externalReference: string;
  callbackUrl: string;
  customerName?: string;
};

const PAYHERO_BASE_URL = "https://backend.payhero.co.ke/api/v2";
const REQUEST_TIMEOUT_MS = 15_000;

type PayHeroRequestPayload = {
  amount: number;
  phone_number: string;
  channel_id: number;
  provider: "m-pesa";
  external_reference: string;
  callback_url: string;
  customer_name?: string;
};

type ParsedPayHeroBody = Record<string, unknown> | string | null;

export class PayHeroRequestError extends Error {
  status: number;
  responseBody: string;
  endpointUrl: string;
  payload: string | null;

  constructor(message: string, status: number, responseBody: ParsedPayHeroBody, endpointUrl: string, payload: PayHeroRequestPayload | null) {
    super(message);
    this.name = "PayHeroRequestError";
    this.status = status;
    this.responseBody = stringifyPayHeroLogValue(responseBody);
    this.endpointUrl = endpointUrl;
    // The callback URL holds this payment's secret token, and the phone is personal data.
    this.payload = payload
      ? stringifyPayHeroLogValue({ ...payload, callback_url: "[redacted]", phone_number: "[redacted]" })
      : null;
  }

  toJSON() {
    return {
      name: this.name,
      message: this.message,
      status: this.status,
      endpointUrl: this.endpointUrl,
      responseBody: this.responseBody,
      payload: this.payload,
    };
  }

  [Symbol.for("nodejs.util.inspect.custom")]() {
    return this.toJSON();
  }
}

function getPayHeroAuthHeader() {
  const basic = process.env.PAYHERO_BASIC_AUTH?.trim();
  if (basic) return basic.startsWith("Basic ") ? basic : `Basic ${basic}`;

  const username = process.env.PAYHERO_API_USERNAME;
  const password = process.env.PAYHERO_API_PASSWORD;

  if (!username) throw new Error("Missing PAYHERO_API_USERNAME.");
  if (!password) throw new Error("Missing PAYHERO_API_PASSWORD.");

  return `Basic ${Buffer.from(`${username}:${password}`).toString("base64")}`;
}

function validateChannelId(channelId?: string | null) {
  if (!channelId) throw new Error("Missing PAYHERO_CHANNEL_ID.");
  if (!/^\d+$/.test(channelId)) throw new Error("PAYHERO_CHANNEL_ID must be numeric.");
  return Number(channelId);
}

function validateAmount(amount: number) {
  const parsedAmount = Number(amount);
  if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
    throw new Error("PayHero amount must be a positive number.");
  }
  return parsedAmount;
}

function validatePhoneNumber(phoneNumber: string) {
  if (!/^254[71]\d{8}$/.test(phoneNumber)) {
    throw new Error("PayHero phone number must be in 2547XXXXXXXX or 2541XXXXXXXX format.");
  }
  return phoneNumber;
}

function validateCallbackUrl(callbackUrl: string) {
  try {
    const url = new URL(callbackUrl);
    if (url.protocol !== "https:" && url.protocol !== "http:") {
      throw new Error("Invalid callback URL protocol.");
    }
    return url.toString();
  } catch {
    throw new Error("PayHero callback_url must be a valid URL.");
  }
}

function stringifyPayHeroLogValue(value: unknown) {
  if (typeof value === "string") return value;
  return JSON.stringify(value, null, 2);
}

async function readPayHeroResponseBody(response: Response): Promise<ParsedPayHeroBody> {
  const text = await response.text();
  if (!text) return null;

  try {
    return JSON.parse(text) as Record<string, unknown>;
  } catch {
    return text;
  }
}

function getPayHeroErrorMessage(status: number, body: ParsedPayHeroBody) {
  if (body && typeof body === "object" && !Array.isArray(body)) {
    const message = body.message || body.error || body.detail;
    if (typeof message === "string" && message.trim()) return message;
  }

  return `PayHero request failed with status ${status}`;
}

async function parsePayHeroResponse(response: Response, endpointUrl: string, payload: PayHeroRequestPayload | null = null): Promise<Record<string, unknown>> {
  const data = await readPayHeroResponseBody(response);

  if (!response.ok) {
    throw new PayHeroRequestError(getPayHeroErrorMessage(response.status, data), response.status, data, endpointUrl, payload);
  }

  return data && typeof data === "object" && !Array.isArray(data) ? data : {};
}

export async function initiatePayHeroPayment(input: PayHeroInitiatePaymentInput) {
  const endpointUrl = process.env.PAYHERO_STK_PUSH_URL || `${PAYHERO_BASE_URL}/payments`;
  const payload: PayHeroRequestPayload = {
    amount: validateAmount(input.amount),
    phone_number: validatePhoneNumber(input.phoneNumber),
    channel_id: validateChannelId(input.channelId),
    provider: "m-pesa",
    external_reference: input.externalReference,
    callback_url: validateCallbackUrl(input.callbackUrl),
    ...(input.customerName ? { customer_name: input.customerName } : {}),
  };

  const response = await fetch(endpointUrl, {
    method: "POST",
    headers: {
      Authorization: getPayHeroAuthHeader(),
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });

  return parsePayHeroResponse(response, endpointUrl, payload);
}

/** @param reference PayHero's own reference from the initiation response, not CheckoutRequestID. */
export async function getPayHeroTransactionStatus(reference: string) {
  const url = new URL(`${PAYHERO_BASE_URL}/transaction-status`);
  url.searchParams.set("reference", reference);

  const response = await fetch(url, {
    headers: {
      Authorization: getPayHeroAuthHeader(),
      "Content-Type": "application/json",
    },
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });

  return parsePayHeroResponse(response, url.toString());
}

function firstText(data: Record<string, unknown>, keys: string[]): string {
  for (const key of keys) {
    const value = data[key];
    if (typeof value === "string" || typeof value === "number") {
      const text = String(value).trim();
      if (text) return text;
    }
  }
  return "";
}

/**
 * Maps a PayHero status response to our status.
 *
 * Only the word SUCCESS means paid. A result code alone, an unknown word or a missing word
 * leaves the payment pending. Free-text descriptions are never read: a word such as
 * "refund" in a message must not reverse a real payment.
 *
 * PayHero documents QUEUED, SUCCESS and FAILED. The other words are accepted in case it
 * sends them; none of them can credit a payment.
 */
export function normalizePayHeroStatus(data: Record<string, unknown>): PaymentStatus {
  const word = firstText(data, ["status", "Status"]).toUpperCase();

  switch (word) {
    case "SUCCESS":
      // PayHero also sends success: true. A contradiction is not a confirmation.
      return data.success === false ? "pending" : "paid";
    case "CANCELLED":
    case "CANCELED":
      return "cancelled";
    case "REVERSED":
    case "REFUNDED":
    case "CHARGEBACK":
      return "reversed";
    case "FAILED": {
      const code = firstText(data, ["ResultCode", "result_code", "resultCode"]);
      return code === "1032" ? "cancelled" : "failed"; // 1032: cancelled on the phone
    }
    default:
      return "pending";
  }
}

/** Keeps PayHero's reference and M-Pesa's CheckoutRequestID apart. */
export function getPayHeroReferences(data: Record<string, unknown>) {
  return {
    providerReference: firstText(data, ["reference", "Reference"]) || null,
    checkoutRequestId:
      firstText(data, ["CheckoutRequestID", "CheckoutRequestId", "checkout_request_id"]) || null,
  };
}

/**
 * The reference we made up for this payment and sent to PayHero. It ties an answer to our
 * transaction; "reference" cannot, because it becomes the M-Pesa code after payment.
 */
export function getPayHeroExternalReference(data: Record<string, unknown>): string | null {
  return firstText(data, ["external_reference", "ExternalReference"]) || null;
}

/** null when PayHero did not state an amount. Such a payment is not credited. */
export function getPayHeroAmount(data: Record<string, unknown>): number | null {
  const text = firstText(data, ["amount", "Amount"]);
  const value = Number(text);
  return text && Number.isFinite(value) ? value : null;
}

export function getPayHeroReceipt(data: Record<string, unknown>): string | null {
  return firstText(data, ["MpesaReceiptNumber", "mpesa_receipt_number", "provider_reference"]) || null;
}
