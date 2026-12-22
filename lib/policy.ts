import crypto from "crypto";

export type PasswordRule = {
  id: string;
  label: string;
  test: (password: string) => boolean;
};

export const MIN_PASSWORD_LENGTH = 8;

export const PASSWORD_RULES: PasswordRule[] = [
  {
    id: "length",
    label: `At least ${MIN_PASSWORD_LENGTH} characters`,
    test: (password) => password.length >= MIN_PASSWORD_LENGTH,
  },
  { id: "upper", label: "At least 1 uppercase letter (A-Z)", test: (password) => /[A-Z]/.test(password) },
  { id: "lower", label: "At least 1 lowercase letter (a-z)", test: (password) => /[a-z]/.test(password) },
  { id: "number", label: "At least 1 number (0-9)", test: (password) => /\d/.test(password) },
  {
    id: "special",
    label: "At least 1 special character (!@#$%...)",
    test: (password) => /[!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?]/.test(password),
  },
];

export const PASSWORD_REQUIREMENTS_MESSAGE =
  `Password must be at least ${MIN_PASSWORD_LENGTH} characters with uppercase, lowercase, number, and special character.`;

export function validatePassword(password: string): { valid: boolean; error: string | null } {
  if (typeof password !== "string") {
    return { valid: false, error: PASSWORD_REQUIREMENTS_MESSAGE };
  }

  for (const rule of PASSWORD_RULES) {
    if (!rule.test(password)) {
      return { valid: false, error: `Password must have: ${rule.label.toLowerCase()}.` };
    }
  }
  return { valid: true, error: null };
}

export function isStrongPassword(password: string): boolean {
  return validatePassword(password).valid;
}

function pick(chars: string): string {
  return chars[crypto.randomInt(0, chars.length)];
}

export function generateTemporaryPassword(): string {
  const upper = "ABCDEFGHJKLMNPQRSTUVWXYZ";
  const lower = "abcdefghijkmnpqrstuvwxyz";
  const numbers = "23456789";
  const special = "!@#$%^&*";

  let password = pick(upper) + pick(lower) + pick(numbers) + pick(special);
  const all = upper + lower + numbers + special;
  for (let i = password.length; i < 12; i++) {
    password += pick(all);
  }

  const chars = password.split("");
  for (let i = chars.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join("");
}
