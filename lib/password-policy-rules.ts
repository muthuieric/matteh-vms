export const MIN_PASSWORD_LENGTH = 8;
export const PASSWORD_REQUIREMENTS_MESSAGE =
  "Password must be at least 8 characters with uppercase, lowercase, number, and special character.";

export function isStrongPassword(password: string): boolean {
  if (!password || password.length < MIN_PASSWORD_LENGTH) return false;
  const hasUpper = /[A-Z]/.test(password);
  const hasLower = /[a-z]/.test(password);
  const hasNumber = /\d/.test(password);
  const hasSpecial = /[!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?]/.test(password);
  return hasUpper && hasLower && hasNumber && hasSpecial;
}
