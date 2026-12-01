import { useI18n } from "vue-i18n";
import type { ValidationIssue } from "@pipelab/shared";
import { validationIssueText } from "../utils/validation-issue-text";

/** Returns `(issue) => localised text`, used wherever a validation issue is shown to the user. */
export const useValidationIssueText = () => {
  const { t, te } = useI18n();
  return (issue: ValidationIssue) =>
    validationIssueText(issue, (key, params) => (te(key) ? t(key, params ?? {}) : key));
};
