import { PASSWORD_RULES, type PasswordRule, type PasswordRuleId } from "@pipelab/constants";

/** Translation keys for each shared password rule: its checklist label and its error message. */
const PASSWORD_RULE_KEYS: Record<PasswordRuleId, { label: string; message: string }> = {
  "min-length": { label: "auth.ten-plus-characters", message: "auth.password-min-length" },
  lowercase: { label: "auth.lowercase-letter", message: "auth.password-lowercase" },
  uppercase: { label: "auth.uppercase-letter", message: "auth.password-uppercase" },
  number: { label: "auth.numeric-digit", message: "auth.password-number" },
  symbol: { label: "auth.special-symbol", message: "auth.password-symbol" },
};

export const passwordRuleLabelKey = (rule: PasswordRule) => PASSWORD_RULE_KEYS[rule.id].label;
export const passwordRuleMessageKey = (rule: PasswordRule) => PASSWORD_RULE_KEYS[rule.id].message;

/** Returns the translation key of the first unmet rule's message, if any. */
export const getPasswordErrorKey = (password: string): string | undefined => {
  const unmet = PASSWORD_RULES.find((rule) => !rule.test(password));
  return unmet ? passwordRuleMessageKey(unmet) : undefined;
};
