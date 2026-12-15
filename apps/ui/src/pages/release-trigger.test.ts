import { describe, expect, it } from "vitest";
import {
  addableKinds,
  defaultTrigger,
  triggerHasOptions,
  triggerSummary,
  upcomingRuns,
} from "./release-trigger";

describe("release trigger", () => {
  it("starts each kind from usable values", () => {
    expect(defaultTrigger("schedule")).toEqual({ kind: "schedule", cron: "0 3 * * *" });
    expect(defaultTrigger("source-change")).toEqual({ kind: "source-change", settleSeconds: 30 });
    expect(defaultTrigger("new-version")).toEqual({ kind: "new-version" });
  });

  it("offers every kind at first, then only another schedule once the others are set", () => {
    expect(addableKinds([])).toEqual(["schedule", "source-change", "new-version"]);
    expect(
      addableKinds([
        { kind: "schedule", cron: "0 3 * * *" },
        { kind: "source-change" },
        { kind: "new-version" },
      ]),
    ).toEqual(["schedule"]);
  });

  it("has options to edit on every kind but new-version", () => {
    expect(triggerHasOptions("schedule")).toBe(true);
    expect(triggerHasOptions("source-change")).toBe(true);
    expect(triggerHasOptions("new-version")).toBe(false);
  });

  it("lists the next times of a cron schedule, and none for a broken one", () => {
    expect(upcomingRuns("0 3 * * *", 2, new Date(2026, 11, 14, 10, 0))).toEqual([
      new Date(2026, 11, 15, 3, 0),
      new Date(2026, 11, 16, 3, 0),
    ]);
    expect(upcomingRuns("nope", 3)).toEqual([]);
  });

  it("summarises a trigger", () => {
    expect(triggerSummary({ kind: "schedule", cron: "0 9 * * 1" })).toMatchObject({
      detail: "release-flow.trigger-summary-schedule",
      params: { cron: "0 9 * * 1" },
    });
    expect(triggerSummary({ kind: "source-change", settleSeconds: 45 }).params).toEqual({
      seconds: 45,
    });
    expect(triggerSummary({ kind: "new-version" }).detail).toBe(
      "release-flow.trigger-new-version-detail",
    );
  });
});
