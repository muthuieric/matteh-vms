// Checked in the browser and again on the server. It catches obvious labels only:
// the answers are encrypted as well, because wording can always get round a list.
const SENSITIVE: RegExp[] = [
  /\bid ?(no|num|number)\b/i,
  /\b(id|ids|identity|identification|passports?|kitambulisho|huduma|ssn|alien card)\b/i,
  /\b(phones?|telephone|tel|mobile|cell ?phone|whatsapp|simu|msisdn)\b/i,
  /\b(kra|pin|tin|tax|nssf|nhif|shif|sha)\b/i,
  /\b(health|medical|medicine|disease|illness|sick(ness)?|diagnosis|disabilit(y|ies)|disabled|hiv|allerg(y|ies)|pregnan(t|cy)|vaccin(e|ated|ation)|covid|blood)\b/i,
  /\b(banks?|credit card|debit card|card number|cvv|iban|m-?pesa|account (no|number)|password)\b/i,
  /\b(religion|tribe|ethnic(ity)?|marital|sexual(ity)?|biometrics?|fingerprints?)\b/i,
];

export const SENSITIVE_LABEL_MESSAGE =
  "Do not ask for ID, passport, phone, KRA PIN, health or bank details here. Use the standard questions for ID and phone.";

/** True when a question's label asks for data that must not go into a custom field. */
export function isSensitiveLabel(label: string): boolean {
  // "I.D. No" and "K.R.A" are read as "ID No" and "KRA"; "national_id" as two words.
  const text = label.normalize("NFKC").replace(/\./g, "").replace(/[_/\\]+/g, " ");
  return SENSITIVE.some((pattern) => pattern.test(text));
}
