export type PasswordRuleId = "min-length" | "lowercase" | "uppercase" | "number" | "symbol";

export interface PasswordRule {
  id: PasswordRuleId;
  label: string;
  message: string;
  test: (password: string) => boolean;
}

/** Single source of truth for password strength, shared by sign-up and password recovery. */
export const PASSWORD_RULES: PasswordRule[] = [
  {
    id: "min-length",
    label: "10+ Characters",
    message: "Password must be at least 10 characters long",
    test: (pwd) => pwd.length >= 10,
  },
  {
    id: "lowercase",
    label: "Lowercase letter",
    message: "Password must contain at least one lowercase letter",
    test: (pwd) => /[a-z]/.test(pwd),
  },
  {
    id: "uppercase",
    label: "Uppercase letter",
    message: "Password must contain at least one uppercase letter",
    test: (pwd) => /[A-Z]/.test(pwd),
  },
  {
    id: "number",
    label: "Numeric digit",
    message: "Password must contain at least one number",
    test: (pwd) => /[0-9]/.test(pwd),
  },
  {
    id: "symbol",
    label: "Special symbol",
    message: "Password must contain at least one symbol",
    test: (pwd) => /[!@#$%^&*()_+\-=[\]{};':"|<>?,./`~.]/.test(pwd),
  },
];

/** Returns the first unmet rule's message, or undefined when the password is acceptable. */
export const getPasswordError = (password: string): string | undefined =>
  PASSWORD_RULES.find((rule) => !rule.test(password))?.message;
