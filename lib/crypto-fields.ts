import crypto from "crypto";

const ALGORITHM = "aes-256-gcm";

function getKey(version: number): Buffer {
  const keys: Record<number, string> = {
    1: process.env.FIELD_ENCRYPTION_KEY || "",
  };
  const active = keys[version] || keys[1];
  if (!active) {
    throw new Error(
      "FIELD_ENCRYPTION_KEY is not set. Add it to .env.local (32-byte hex or base64)."
    );
  }
  const key = Buffer.from(active, "base64");
  if (key.length !== 32) {
    const hex = Buffer.from(active, "hex");
    if (hex.length === 32) return hex;
    throw new Error("FIELD_ENCRYPTION_KEY must decode to 32 bytes.");
  }
  return key;
}

const ACTIVE_VERSION = 1;

export function encryptField(plaintext: string): string {
  if (!plaintext) return "";
  const key = getKey(ACTIVE_VERSION);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
  const encrypted = Buffer.concat([
    cipher.update(plaintext, "utf8"),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  return [
    `v${ACTIVE_VERSION}`,
    iv.toString("base64"),
    tag.toString("base64"),
    encrypted.toString("base64"),
  ].join(".");
}

export function decryptField(payload: string): string {
  if (!payload) return "";
  try {
    const parts = payload.split(".");
    if (parts.length !== 4) return "";
    const version = parseInt(parts[0].replace("v", ""), 10);
    if (!Number.isFinite(version)) return "";
    const key = getKey(version);
    const iv = Buffer.from(parts[1], "base64");
    const tag = Buffer.from(parts[2], "base64");
    const encrypted = Buffer.from(parts[3], "base64");
    const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([
      decipher.update(encrypted),
      decipher.final(),
    ]).toString("utf8");
  } catch {
    return "";
  }
}

export function decryptOrLegacy(
  encrypted: string | null | undefined,
  legacy: string | null | undefined
): string {
  return decryptField(encrypted || "") || legacy || "";
}

export function hashField(value: string): string {
  if (!value) return "";
  const salt = process.env.FIELD_HASH_SALT;
  if (!salt) {
    throw new Error(
      "FIELD_HASH_SALT is not set. Add it to .env.local to hash identifiers."
    );
  }
  return crypto
    .createHmac("sha256", salt)
    .update(value.trim().toLowerCase())
    .digest("hex");
}

export function last4(value: string): string {
  if (!value) return "";
  const digits = value.replace(/\D/g, "");
  return digits.slice(-4);
}

export function maskField(value: string): string {
  if (!value) return "";
  const l4 = last4(value);
  if (l4) return `••••${l4}`;
  const trimmed = value.trim();
  if (trimmed.length <= 2) return "••";
  return `••${trimmed.slice(-2)}`;
}
