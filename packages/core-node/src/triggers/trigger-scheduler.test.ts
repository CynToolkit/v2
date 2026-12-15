import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ReleaseConfig, ReleaseTriggerConfig } from "@pipelab/shared";
import { TriggerScheduler, type TriggerSchedulerDeps } from "./trigger-scheduler";

const workflow = (id: string, ...triggers: ReleaseTriggerConfig[]): ReleaseConfig =>
  ({
    version: "3.1.0",
    id,
    project: "p",
    name: id,
    source: { provider: "folder", config: { path: `/src/${id}` } },
    builds: [],
    destinations: [],
    ...(triggers.length ? { triggers } : {}),
  }) as ReleaseConfig;

describe("TriggerScheduler", () => {
  let workflows: ReleaseConfig[];
  let changed: Map<string, () => void>;
  let closed: string[];
  let runs: Array<{ id: string; reason: string }>;
  let finishRun: (() => void) | undefined;
  let declared: string | undefined;
  let built: string | undefined;
  let deps: TriggerSchedulerDeps;
  let scheduler: TriggerScheduler;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 14, 10, 0, 0));
    workflows = [];
    changed = new Map();
    closed = [];
    runs = [];
    finishRun = undefined;
    declared = "1.0.0";
    built = undefined;
    deps = {
      readSourceVersion: async () => declared,
      lastBuiltVersion: async () => built,
      listWorkflows: async () => workflows,
      runWorkflow: (config, reason) => {
        runs.push({ id: config.id, reason });
        return new Promise<void>((resolve) => {
          finishRun = resolve;
        });
      },
      watchSource: (config, onChange) => {
        changed.set(config.id, onChange);
        return { close: () => closed.push(config.id) };
      },
      log: () => {},
      tickMs: 1000,
    };
    scheduler = new TriggerScheduler(deps);
  });

  afterEach(() => {
    scheduler.stop();
    vi.useRealTimers();
  });

  it("leaves manual workflows alone", async () => {
    workflows = [workflow("a"), { ...workflow("b"), triggers: [] }];
    await scheduler.tick();
    await vi.advanceTimersByTimeAsync(24 * 3600_000);
    expect(runs).toEqual([]);
    expect(changed.size).toBe(0);
  });

  it("builds on schedule, then again after the interval", async () => {
    workflows = [workflow("a", { kind: "schedule", cron: "*/10 * * * *" })];
    scheduler.start();
    await vi.advanceTimersByTimeAsync(9 * 60_000);
    expect(runs).toEqual([]);
    await vi.advanceTimersByTimeAsync(2 * 60_000);
    expect(runs).toEqual([{ id: "a", reason: "schedule" }]);
    finishRun?.();
    await vi.advanceTimersByTimeAsync(10 * 60_000);
    expect(runs).toHaveLength(2);
  });

  it("skips a schedule that is due while the previous build still runs", async () => {
    workflows = [workflow("a", { kind: "schedule", cron: "*/5 * * * *" })];
    scheduler.start();
    await vi.advanceTimersByTimeAsync(11 * 60_000);
    expect(runs).toHaveLength(1);
    finishRun?.();
    await vi.advanceTimersByTimeAsync(5 * 60_000);
    expect(runs).toHaveLength(2);
  });

  it("builds once after the source stops changing", async () => {
    workflows = [workflow("a", { kind: "source-change", settleSeconds: 30 })];
    await scheduler.tick();
    changed.get("a")!();
    await vi.advanceTimersByTimeAsync(20_000);
    changed.get("a")!();
    await vi.advanceTimersByTimeAsync(20_000);
    expect(runs).toEqual([]);
    await vi.advanceTimersByTimeAsync(11_000);
    expect(runs).toEqual([{ id: "a", reason: "source-change" }]);
  });

  it("ignores changes made while its own build runs", async () => {
    workflows = [workflow("a", { kind: "source-change", settleSeconds: 5 })];
    await scheduler.tick();
    changed.get("a")!();
    await vi.advanceTimersByTimeAsync(6_000);
    expect(runs).toHaveLength(1);
    changed.get("a")!();
    finishRun?.();
    await vi.advanceTimersByTimeAsync(10_000);
    expect(runs).toHaveLength(1);
  });

  it("stops watching when the trigger is set back to manual or the source moves", async () => {
    workflows = [workflow("a", { kind: "source-change" })];
    await scheduler.tick();
    workflows = [{ ...workflows[0]!, source: { provider: "folder", config: { path: "/other" } } }];
    await scheduler.tick();
    expect(closed).toEqual(["a"]);
    workflows = [workflow("a")];
    await scheduler.tick();
    expect(closed).toEqual(["a", "a"]);
  });

  it("keeps going when a build fails to start", async () => {
    const log = vi.fn();
    scheduler = new TriggerScheduler({
      ...deps,
      log,
      runWorkflow: async () => {
        throw new Error("no version");
      },
    });
    workflows = [workflow("a", { kind: "schedule", cron: "*/5 * * * *" })];
    scheduler.start();
    await vi.advanceTimersByTimeAsync(11 * 60_000);
    expect(log).toHaveBeenCalledWith(
      expect.stringContaining("could not build (schedule): no version"),
    );
  });

  it("takes the first version it sees as the starting point, then builds the next one", async () => {
    workflows = [workflow("a", { kind: "new-version" })];
    scheduler.start();
    await vi.advanceTimersByTimeAsync(1000);
    expect(runs).toEqual([]);
    declared = "1.1.0";
    changed.get("a")!();
    await vi.advanceTimersByTimeAsync(20_000);
    expect(runs).toEqual([]);
    await vi.advanceTimersByTimeAsync(11_000);
    expect(runs).toEqual([{ id: "a", reason: "new-version" }]);
  });

  it("reads the version once after a series of saves, and builds only when it changed", async () => {
    built = "1.0.0";
    declared = "1.0.0";
    const readSourceVersion = vi.fn(async () => declared);
    scheduler = new TriggerScheduler({ ...deps, readSourceVersion });
    workflows = [workflow("a", { kind: "new-version" })];
    scheduler.start();
    await vi.advanceTimersByTimeAsync(1000);
    readSourceVersion.mockClear();
    for (let save = 0; save < 3; save += 1) {
      changed.get("a")!();
      await vi.advanceTimersByTimeAsync(10_000);
    }
    await vi.advanceTimersByTimeAsync(31_000);
    expect(readSourceVersion).toHaveBeenCalledTimes(1);
    expect(runs).toEqual([]);
  });

  it("compares with the last build when there is one, so a bump made while closed is built", async () => {
    built = "1.0.0";
    declared = "1.0.1";
    workflows = [workflow("a", { kind: "new-version" })];
    scheduler.start();
    await vi.advanceTimersByTimeAsync(1000);
    expect(runs).toEqual([{ id: "a", reason: "new-version" }]);
  });

  it("looks again every hour in case the source cannot be watched", async () => {
    workflows = [workflow("a", { kind: "new-version" })];
    scheduler.start();
    await vi.advanceTimersByTimeAsync(1000);
    declared = "2.0.0";
    await vi.advanceTimersByTimeAsync(59 * 60_000);
    expect(runs).toEqual([]);
    await vi.advanceTimersByTimeAsync(2 * 60_000);
    expect(runs).toEqual([{ id: "a", reason: "new-version" }]);
  });

  it("does not build a version again when its build failed to start", async () => {
    built = "1.0.0";
    declared = "1.0.1";
    const spy = vi.fn(async () => {
      throw new Error("no connection");
    });
    scheduler = new TriggerScheduler({ ...deps, runWorkflow: spy });
    workflows = [workflow("a", { kind: "new-version" })];
    scheduler.start();
    await vi.advanceTimersByTimeAsync(3 * 3600_000);
    expect(spy).toHaveBeenCalledTimes(1);
  });

  it("does nothing while the source declares no version", async () => {
    declared = undefined;
    workflows = [workflow("a", { kind: "new-version" })];
    scheduler.start();
    await vi.advanceTimersByTimeAsync(3 * 3600_000);
    expect(runs).toEqual([]);
  });

  it("starts a build from whichever trigger fires, and never two at once", async () => {
    workflows = [
      workflow(
        "a",
        { kind: "schedule", cron: "*/5 * * * *" },
        { kind: "schedule", cron: "*/10 * * * *" },
        { kind: "source-change", settleSeconds: 5 },
      ),
    ];
    scheduler.start();
    await vi.advanceTimersByTimeAsync(1000);
    changed.get("a")!();
    await vi.advanceTimersByTimeAsync(6000);
    expect(runs).toEqual([{ id: "a", reason: "source-change" }]);
    // Both schedules are due at 10:10 while that build is still running: both are skipped.
    await vi.advanceTimersByTimeAsync(11 * 60_000);
    expect(runs).toHaveLength(1);
    finishRun?.();
    await vi.advanceTimersByTimeAsync(5 * 60_000);
    expect(runs.map((run) => run.reason)).toEqual(["source-change", "schedule"]);
  });

  it("keeps the other triggers when one is removed", async () => {
    workflows = [
      workflow("a", { kind: "source-change" }, { kind: "schedule", cron: "*/5 * * * *" }),
    ];
    scheduler.start();
    await vi.advanceTimersByTimeAsync(1000);
    workflows = [workflow("a", { kind: "schedule", cron: "*/5 * * * *" })];
    await vi.advanceTimersByTimeAsync(6 * 60_000);
    expect(closed).toEqual(["a"]);
    expect(runs).toEqual([{ id: "a", reason: "schedule" }]);
  });
});
