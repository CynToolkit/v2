import { describe, expect, it } from "vitest";
import { nextScheduledRun, validateReleaseTriggers } from "./trigger";

describe("validateReleaseTriggers", () => {
  it("accepts no triggers and any mix of valid ones", () => {
    expect(validateReleaseTriggers(undefined)).toEqual([]);
    expect(validateReleaseTriggers([])).toEqual([]);
    expect(
      validateReleaseTriggers([
        { kind: "schedule", cron: "*/15 * * * *" },
        { kind: "schedule", cron: "30 3 * * 1-5" },
        { kind: "source-change", settleSeconds: 30 },
        { kind: "new-version" },
      ]),
    ).toEqual([]);
  });

  it("rejects what a trigger cannot run, and points at the trigger", () => {
    for (const trigger of [
      "manual",
      { kind: "manual" },
      { kind: "webhook" },
      { kind: "source-change", settleSeconds: 1 },
      { kind: "schedule" },
      { kind: "schedule", cron: "* * * *" },
      { kind: "schedule", cron: "* * * * *" },
      { kind: "schedule", cron: "0,2 * * * *" },
    ])
      expect(validateReleaseTriggers([trigger]), JSON.stringify(trigger)).toMatchObject([
        { path: "triggers.0" },
      ]);
    expect(validateReleaseTriggers({ kind: "new-version" })).toHaveLength(1);
  });

  it("allows one source-change and one new-version trigger", () => {
    expect(
      validateReleaseTriggers([{ kind: "new-version" }, { kind: "new-version" }]),
    ).toHaveLength(1);
    expect(
      validateReleaseTriggers([{ kind: "source-change" }, { kind: "source-change" }]),
    ).toHaveLength(1);
  });
});

describe("nextScheduledRun", () => {
  it("follows the cron expression", () => {
    expect(
      nextScheduledRun({ kind: "schedule", cron: "0 3 * * *" }, new Date(2026, 11, 14, 10, 0)),
    ).toEqual(new Date(2026, 11, 15, 3, 0));
    expect(nextScheduledRun({ kind: "schedule", cron: "nope" }, new Date())).toBeUndefined();
  });
});
