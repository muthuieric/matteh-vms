import crypto from "crypto";
export {
  MIN_PASSWORD_LENGTH,
  PASSWORD_REQUIREMENTS_MESSAGE,
  isStrongPassword,
} from "./password-policy-rules";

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

  const chars = password.split("");
  for (let i = chars.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join("");
}
