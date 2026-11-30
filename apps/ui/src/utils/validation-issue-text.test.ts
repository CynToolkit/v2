import { describe, expect, it } from "vitest";
import { validationIssueKey, validationIssueText } from "./validation-issue-text";

const issue = {
  code: "godot.preset.required",
  message: "Choose a preset for web.",
  severity: "error" as const,
  params: { target: "web" },
};

describe("validationIssueText", () => {
  it("maps a dotted code to a validation message key", () => {
    expect(validationIssueKey("source.path.required")).toBe("validation.source-path-required");
  });

  it("uses the translation and passes the issue params", () => {
    const calls: unknown[] = [];
    const text = validationIssueText(issue, (key, params) => {
      calls.push([key, params]);
      return "Choisis un preset pour web.";
    });
    expect(text).toBe("Choisis un preset pour web.");
    expect(calls).toEqual([["validation.godot-preset-required", { target: "web" }]]);
  });

  it("falls back to the English message when the code has no translation", () => {
    expect(validationIssueText({ ...issue, code: "external.preset.required" }, (key) => key)).toBe(
      "Choose a preset for web.",
    );
  });
});
