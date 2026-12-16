import { describe, expect, it } from "vitest";
import type { BuildHistoryEntry } from "@pipelab/shared";
import {
  getAttentionItems,
  getDeployments,
  getOverviewStats,
  getWorkflowHealth,
} from "./dashboard-overview";

const NOW = Date.UTC(2026, 10, 24, 12);
const HOUR = 3_600_000;

const run = (
  id: string,
  workflowId: string,
  status: BuildHistoryEntry["status"],
  hoursAgo: number,
  extra: Partial<BuildHistoryEntry> = {},
): BuildHistoryEntry => ({
  id,
  projectId: "p",
  workflowId,
  projectName: "P",
  status,
  startTime: NOW - hoursAgo * HOUR,
  steps: [],
  totalSteps: 0,
  completedSteps: 0,
  failedSteps: 0,
  cancelledSteps: 0,
  logs: [],
  createdAt: NOW - hoursAgo * HOUR,
  updatedAt: NOW - hoursAgo * HOUR,
  ...extra,
});

const workflows = [
  { id: "a", name: "A" },
  { id: "b", name: "B" },
  { id: "c", name: "C" },
];

describe("getAttentionItems", () => {
  it("flags only the latest run of each workflow and orders failures first", () => {
    const items = getAttentionItems(
      [
        run("a1", "a", "failed", 30),
        run("a2", "a", "completed", 2),
        run("b1", "b", "completed-with-errors", 5, {
          deliveries: [
            {
              id: "d",
              destinationId: "steam",
              destinationName: "Steam",
              slotId: "output",
              artifactId: "x",
              status: "failed",
              startedAt: 0,
              completedAt: 1,
              duration: 1,
            },
          ],
        }),
        run("c1", "c", "failed", 8, {
          steps: [
            {
              id: "s",
              name: "s",
              status: "failed",
              startTime: 0,
              logs: [],
              error: { message: "Boom\nstack", timestamp: 0 },
            },
          ],
        }),
      ],
      workflows,
      [{ id: "broken-one", error: "Malformed JSON\nat line 1" }],
    );
    expect(items.map((item) => [item.kind, item.workflowId, item.detail])).toEqual([
      ["failed", "c", ""],
      ["partial", "b", "Steam"],
      ["broken", "broken-one", ""],
    ]);
  });

  it("ignores a running latest run and workflows without runs", () => {
    expect(getAttentionItems([run("a1", "a", "running", 0.1)], workflows, [])).toEqual([]);
  });
});

describe("getOverviewStats", () => {
  it("compares the success rate and median duration with the previous period", () => {
    const stats = getOverviewStats(
      [
        run("1", "a", "completed", 24, { duration: 60_000 }),
        run("2", "a", "completed", 48, { duration: 120_000 }),
        run("3", "a", "failed", 72),
        run("4", "a", "running", 1),
        run("5", "a", "completed", 24 * 20, { duration: 300_000 }),
        run("6", "a", "failed", 24 * 21),
      ],
      NOW,
    );
    expect(stats.finishedRuns).toBe(3);
    expect(stats.totalRuns).toBe(4);
    expect(stats.successRate?.value).toBeCloseTo(66.67, 1);
    expect(stats.successRate?.delta).toBeCloseTo(16.67, 1);
    expect(stats.medianDuration).toEqual({ value: 90_000, delta: -210_000 });
    expect(stats.runsPerDay).toHaveLength(14);
    expect(stats.runsPerDay.reduce((sum, count) => sum + count, 0)).toBe(4);
  });

  it("covers every run for all time, in at most 30 bars, with nothing to compare", () => {
    const stats = getOverviewStats(
      [
        run("1", "a", "completed", 24 * 400, { duration: 60_000 }),
        run("2", "a", "failed", 24 * 100),
        run("3", "a", "completed", 24),
      ],
      NOW,
      "all",
    );
    expect(stats.allTime).toBe(true);
    expect(stats.totalRuns).toBe(3);
    expect(stats.periodDays).toBe(400);
    expect(stats.bucketDays).toBe(14);
    expect(stats.runsPerDay.length).toBeLessThanOrEqual(30);
    expect(stats.runsPerDay.reduce((sum, count) => sum + count, 0)).toBe(3);
    expect(stats.successRate?.value).toBeCloseTo(66.67, 1);
    expect(stats.successRate?.delta).toBeUndefined();
  });

  it("reports runs older than 14 days when a longer period is chosen", () => {
    const runs = [run("1", "a", "completed", 24 * 20), run("2", "a", "completed", 24)];
    expect(getOverviewStats(runs, NOW).totalRuns).toBe(1);
    expect(getOverviewStats(runs, NOW, 30).totalRuns).toBe(2);
  });

  it("reports no trend without finished runs", () => {
    const stats = getOverviewStats([], NOW);
    expect(stats.successRate).toBeUndefined();
    expect(stats.medianDuration).toBeUndefined();
  });
});

describe("getWorkflowHealth", () => {
  it("lists recent statuses oldest first and keeps workflows that never ran", () => {
    const rows = getWorkflowHealth(
      [run("a1", "a", "failed", 10), run("a2", "a", "completed", 5)],
      workflows,
    );
    expect(rows[0]?.recent).toEqual(["failed", "completed"]);
    expect(rows[0]?.lastRun?.id).toBe("a2");
    expect(rows[2]?.lastRun).toBeUndefined();
    expect(rows[2]?.recent).toEqual([]);
  });
});

describe("getDeployments", () => {
  const delivery = (
    destinationId: string,
    status: "completed" | "failed",
    completedAt: number,
  ) => ({
    id: `${destinationId}-${completedAt}`,
    destinationId,
    destinationName: destinationId,
    slotId: "s",
    artifactId: "a",
    status,
    startedAt: completedAt,
    completedAt,
    duration: 1,
  });

  it("shows the latest completed version and flags a newer failed attempt", () => {
    const rows = getDeployments(
      [
        run("old", "w", "completed", 48, {
          version: "1.0.0",
          deliveries: [delivery("steam", "completed", NOW - 48 * HOUR)],
        }),
        run("new", "w", "completed-with-errors", 2, {
          version: "1.1.0",
          deliveries: [
            delivery("steam", "failed", NOW - 2 * HOUR),
            delivery("itch", "completed", NOW - 3 * HOUR),
          ],
        }),
      ],
      [{ id: "w", name: "Game" }],
    );
    const steam = rows.find((row) => row.destinationId === "steam");
    expect(steam).toMatchObject({ version: "1.0.0", lastAttemptFailed: true, runId: "old" });
    expect(rows.find((row) => row.destinationId === "itch")).toMatchObject({
      version: "1.1.0",
      lastAttemptFailed: false,
    });
  });
});
