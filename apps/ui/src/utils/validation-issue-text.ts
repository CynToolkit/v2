import type { ValidationIssue } from "@pipelab/shared";

type IssueTranslate = (key: string, params?: Record<string, string | number>) => string;
type TranslatableIssue = Pick<ValidationIssue, "message" | "params"> & { code: string };

/** The `validation.*` message key for an issue code, e.g. `source.path.required` -> `validation.source-path-required`. */
export const validationIssueKey = (code: string) => `validation.${code.replaceAll(".", "-")}`;

/**
 * Localised text for a planner/validation issue. Falls back to the issue's English `message` when
 * the code has no translation (for example a provider that ships a new code).
 */
export const validationIssueText = (issue: TranslatableIssue, translate: IssueTranslate) => {
  const key = validationIssueKey(issue.code);
  const text = translate(key, issue.params ?? {});
  return text && text !== key ? text : issue.message;
};

/** Localised reason a target is unavailable, falling back to the English `reason`. */
export const availabilityText = (
  availability: { reason?: string; code?: string; params?: Record<string, string | number> },
  translate: IssueTranslate,
) => {
  if (!availability.code) return availability.reason;
  const key = `availability.${availability.code}`;
  const text = translate(key, availability.params ?? {});
  return text && text !== key ? text : availability.reason;
};
