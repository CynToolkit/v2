import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PREFLIGHT_STEP_ID, PREFLIGHT_TASK_ID } from "@pipelab/shared";
import type {
  PreflightResult,
  ProviderDefinition,
  ReleaseConfig,
  ReleaseRegistry,
} from "@pipelab/shared";
import {
  createLocalHost,
  runWorkflow,
  type Workflow,
  type WorkflowEvent,
  type WorkflowValueResolver,
} from "@pipelab/workflow-runtime";
import { partialDouble } from "@pipelab/shared/test-doubles";
import type { ProviderServices } from "../workflow-tasks";
import { workflowForRun, type PreflightOutcome } from "../release/preflight";
import { createPreflightTask } from "./preflight";

const workflow = partialDouble<Workflow>({
  version: 1,
  steps: [
    { id: "build", uses: "task:build" },
    {
      id: "upload",
      uses: "task:upload",
      needs: ["build"],
      with: { accountConnectionId: "acct" },
    },
  ],
});

const prepared = {
  workflow,
  config: partialDouble<ReleaseConfig>({
    destinations: [
      { id: "d1", provider: "dest", name: "Main", enabled: true, config: {}, slots: [] },
    ],
  }),
  registry: partialDouble<ReleaseRegistry>({ destinations: [{ id: "dest", label: "Store" }] }),
  connectionRequirements: [
    { alias: "acct", required: true, fields: [], providerId: "plugin.x", integrationName: "X" },
  ],
};

const providers = (connection: PreflightResult, destinationChecks: string[]) =>
  partialDouble<readonly ProviderDefinition<ProviderServices>[]>([
    {
      id: "plugin.x",
      connectionTests: {
        "plugin.x": {
          prepare: async ({ report }: { report: (p: { message: string }) => void }) =>
            report({ message: "Installing X" }),
          test: async () => connection,
        },
      },
      preflights: {
        "task:upload": async () => {
          destinationChecks.push("upload");
          return { status: "verified" } as const;
        },
      },
    },
  ]);

describe("preflight step", () => {
  let root: string | undefined;
  afterEach(async () => {
    if (root) await rm(root, { recursive: true, force: true });
    root = undefined;
  });

  const run = async (connection: PreflightResult) => {
    root = await mkdtemp(join(tmpdir(), "preflight-step-"));
    const destinationChecks: string[] = [];
    const ran: string[] = [];
    const events: WorkflowEvent[] = [];
    let outcomes: PreflightOutcome[] | undefined;
    const runnable = workflowForRun(prepared, providers(connection, destinationChecks), {});
    const services = partialDouble<ProviderServices>({});
    const valueResolver = {
      connectionValues: { acct: { user: "u" } },
      resolveInputs: (step) => (step.with ?? {}) as Record<string, unknown>,
      redactString: (value: string) => value,
      redactObject: <T>(value: T) => value,
    } as WorkflowValueResolver;
    let failure: Error | undefined;
    const result = await runWorkflow(runnable, {
      host: createLocalHost(root),
      services,
      tasks: {
        [PREFLIGHT_TASK_ID]: createPreflightTask({
          scope: { ...prepared, providers: providers(connection, destinationChecks) },
          run: { valueResolver, services },
          onOutcomes: (value) => (outcomes = value),
        }),
        "task:build": vi.fn(async () => void ran.push("build")),
        "task:upload": vi.fn(async () => void ran.push("upload")),
      },
      onEvent: (event) => events.push(event),
    }).catch((error: Error) => {
      failure = error;
      return undefined;
    });
    return { result, failure, events, ran, destinationChecks, outcomes };
  };

  it("leads the workflow, and every other step waits for it", () => {
    const runnable = workflowForRun(prepared, providers({ status: "verified" }, []), {});
    expect(runnable.steps.map((step) => step.id)).toEqual([PREFLIGHT_STEP_ID, "build", "upload"]);
    expect(runnable.steps.slice(1).every((step) => step.needs?.includes(PREFLIGHT_STEP_ID))).toBe(
      true,
    );
    expect(runnable.steps[0]?.phases?.map((phase) => phase.id)).toEqual([
      "connection-acct",
      "destination-upload",
    ]);
    expect(workflowForRun(prepared, [], { skipPreflight: true })).toBe(workflow);
  });

  it("shows each check as a phase, then runs the steps", async () => {
    const { result, events, ran, destinationChecks } = await run({ status: "verified" });
    expect(result?.status).toBe("completed");
    expect(ran).toEqual(["build", "upload"]);
    expect(destinationChecks).toEqual(["upload"]);
    const preflight = events
      .filter((event) => "stepId" in event && event.stepId === PREFLIGHT_STEP_ID)
      .map((event) => ("phaseId" in event ? `${event.type}:${event.phaseId}` : event.type));
    expect(preflight).toEqual([
      "step.started",
      "step.progress",
      "step.log",
      "phase.started:connection-acct",
      "step.progress",
      "step.log",
      "step.log",
      "phase.completed:connection-acct",
      "step.progress",
      "step.log",
      "phase.started:destination-upload",
      "step.log",
      "phase.completed:destination-upload",
      "step.progress",
      "step.completed",
    ]);
    // The step's one progress counts the checks done, so it only moves forward, and names the
    // check while it reports.
    const progress = events.flatMap((event) =>
      event.type === "step.progress" && event.stepId === PREFLIGHT_STEP_ID
        ? [{ message: event.message, percent: event.percent }]
        : [],
    );
    expect(progress).toEqual([
      { message: "Running checks", percent: 0 },
      { message: expect.stringContaining("Installing X"), percent: 0 },
      { message: "Running checks", percent: 50 },
      { message: "Running checks", percent: 100 },
    ]);
    // The step's log tells each check's outcome too, not only the phase list.
    const logged = events
      .filter((event) => event.type === "step.log" && event.stepId === PREFLIGHT_STEP_ID)
      .map((event) => ("message" in event ? String(event.message) : ""));
    expect(logged.some((line) => line.endsWith(": checking"))).toBe(true);
    expect(logged.filter((line) => line.endsWith(": verified"))).toHaveLength(2);
    // Every other step starts after the preflight completes.
    const order = events.flatMap((event) =>
      event.type === "step.started" || event.type === "step.completed"
        ? [`${event.type}:${event.stepId}`]
        : [],
    );
    expect(order.indexOf("step.completed:preflight")).toBeLessThan(
      order.indexOf("step.started:build"),
    );
  });

  it("fails the step on a rejected connection and runs nothing else", async () => {
    const { failure, events, ran, destinationChecks, outcomes } = await run({
      status: "failed",
      message: "key rejected",
    });
    expect(failure?.name).toBe("PreflightFailedError");
    expect(failure?.message).toContain("X (acct): key rejected");
    expect(ran).toEqual([]);
    expect(destinationChecks).toEqual([]);
    expect(events).toContainEqual(
      expect.objectContaining({ type: "phase.failed", phaseId: "connection-acct" }),
    );
    expect(events).toContainEqual(
      expect.objectContaining({ type: "phase.skipped", phaseId: "destination-upload" }),
    );
    expect(events).toContainEqual(
      expect.objectContaining({ type: "step.failed", stepId: PREFLIGHT_STEP_ID }),
    );
    for (const stepId of ["build", "upload"]) {
      expect(events).toContainEqual(
        expect.objectContaining({ type: "step.skipped", stepId, blockedBy: [PREFLIGHT_STEP_ID] }),
      );
    }
    expect(outcomes?.map((outcome) => outcome.result.status)).toEqual(["failed"]);
  });
});
