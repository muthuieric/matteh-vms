import crypto from "crypto";

export const MIN_PASSWORD_LENGTH = 8;
export const PASSWORD_REQUIREMENTS_MESSAGE =
  "Password must be at least 8 characters with uppercase, lowercase, number, and special character.";

export const DEFAULT_HOST_PASSWORD = "Karibu@2024";

export function isStrongPassword(password: string): boolean {
  if (!password || password.length < MIN_PASSWORD_LENGTH) return false;
  const hasUpper = /[A-Z]/.test(password);
  const hasLower = /[a-z]/.test(password);
  const hasNumber = /\d/.test(password);
  const hasSpecial = /[!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?]/.test(password);
  return hasUpper && hasLower && hasNumber && hasSpecial;
}

function pick(chars: string): string {
  return chars[crypto.randomInt(0, chars.length)];
}

export function generateTemporaryPassword(): string {
  const upper = "ABCDEFGHJKLMNPQRSTUVWXYZ";
  const lower = "abcdefghijkmnpqrstuvwxyz";
  const numbers = "23456789";
  const special = "!@#$%^&*";

  let password = "";
  password += pick(upper);
  password += pick(lower);
  password += pick(numbers);
  password += pick(special);

  const all = upper + lower + numbers + special;
  for (let i = password.length; i < 12; i++) {
    password += pick(all);
  }

  // Fisher-Yates shuffle with secure RNG
  const chars = password.split("");
  for (let i = chars.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join("");
}