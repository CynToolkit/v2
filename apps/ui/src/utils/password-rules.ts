export type PasswordRuleId = "min-length" | "lowercase" | "uppercase" | "number" | "symbol";

export interface PasswordRule {
  id: PasswordRuleId;
  /** Translation keys for the checklist label and the validation message. */
  labelKey: string;
  messageKey: string;
  test: (password: string) => boolean;
}

/** Single source of truth for password strength, shared by sign-up and password recovery. */
export const PASSWORD_RULES: PasswordRule[] = [
  {
    id: "min-length",
    labelKey: "auth.ten-plus-characters",
    messageKey: "auth.password-min-length",
    test: (pwd) => pwd.length >= 10,
  },
  {
    id: "lowercase",
    labelKey: "auth.lowercase-letter",
    messageKey: "auth.password-lowercase",
    test: (pwd) => /[a-z]/.test(pwd),
  },
  {
    id: "uppercase",
    labelKey: "auth.uppercase-letter",
    messageKey: "auth.password-uppercase",
    test: (pwd) => /[A-Z]/.test(pwd),
  },
  {
    id: "number",
    labelKey: "auth.numeric-digit",
    messageKey: "auth.password-number",
    test: (pwd) => /[0-9]/.test(pwd),
  },
  {
    id: "symbol",
    labelKey: "auth.special-symbol",
    messageKey: "auth.password-symbol",
    test: (pwd) => /[!@#$%^&*()_+\-=[\]{};':"|<>?,./`~.]/.test(pwd),
  },
];

/** Returns the translation key of the first unmet rule's message, if any. */
export const getPasswordErrorKey = (password: string): string | undefined =>
  PASSWORD_RULES.find((rule) => !rule.test(password))?.messageKey;
