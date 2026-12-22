export type PasswordRule = {
  id: string;
  label: string;
  test: (password: string) => boolean;
};

export const PASSWORD_RULES: PasswordRule[] = [
  { id: "length", label: "At least 8 characters", test: (p) => p.length >= 8 },
  { id: "upper", label: "At least 1 uppercase letter (A-Z)", test: (p) => /[A-Z]/.test(p) },
  { id: "lower", label: "At least 1 lowercase letter (a-z)", test: (p) => /[a-z]/.test(p) },
  { id: "number", label: "At least 1 number (0-9)", test: (p) => /\d/.test(p) },
  {
    id: "special",
    label: "At least 1 special character (!@#$%...)",
    test: (p) => /[^A-Za-z0-9]/.test(p),
  },
];

export function validatePassword(password: string): { valid: boolean; error: string | null } {
  for (const rule of PASSWORD_RULES) {
    if (!rule.test(password)) {
      return { valid: false, error: `Password must have: ${rule.label.toLowerCase()}.` };
    }
  }
  return { valid: true, error: null };
}