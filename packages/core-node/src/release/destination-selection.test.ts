import { afterEach, describe, expect, it, vi } from "vitest";
import { createReleaseConfig, type ReleaseConfig } from "@pipelab/shared";
import { prepareReleaseWorkflow, WorkflowPlanError } from "../handlers/workflow";
import { buildCoreReleaseRegistry } from "./registry";
import { scopeReleaseConfigToDestinations } from "./destination-selection";

const host = { platform: process.platform, architecture: process.arch };

const bundle = (id: string): ReleaseConfig["builds"][number] => ({
  id,
  type: "bundle",
  engine: "@pipelab/core/bundle",
  config: {},
  inputs: [{ source: true }],
  targets: [{ id: "zip", config: {} }],
});

const zip = (
  id: string,
  buildId: string,
  enabled = true,
): ReleaseConfig["destinations"][number] => ({
  id,
  provider: "@pipelab/core/destination/zip",
  enabled,
  config: {},
  slots: [
    {
      id: "main",
      enabled: true,
      input: { buildId, targetId: "zip" },
      config: { outputPath: `/tmp/${id}.zip` },
    },
    {
      id: "extra",
      enabled: true,
      input: { buildId, targetId: "zip" },
      config: { outputPath: `/tmp/${id}-extra.zip` },
    },
  ],
});

const config = (): ReleaseConfig => ({
  ...createReleaseConfig({
    id: "scoped",
    project: "project",
    name: "Scoped",
    source: { provider: "@pipelab/core/source/folder", config: { path: "/tmp/game" } },
  }),
  builds: [bundle("alpha"), bundle("beta")],
  destinations: [zip("zip-alpha", "alpha"), zip("zip-beta", "beta"), zip("zip-off", "beta", false)],
});

const scope = (selectors: string[], source = config()) =>
  scopeReleaseConfigToDestinations(source, selectors, buildCoreReleaseRegistry(), host);

const deliveries = (selectors: string[]) =>
  prepareReleaseWorkflow(config(), "1.0.0", {}, "", selectors).workflow.steps.flatMap((step) =>
    step.delivery ? [`${step.delivery.destinationId}:${step.delivery.slotId}`] : [],
  );

afterEach(() => vi.unstubAllEnvs());

describe("scopeReleaseConfigToDestinations", () => {
  it("turns off every destination that was not chosen and leaves the saved config alone", () => {
    const saved = config();
    const { config: scoped, issues } = scope(["zip-alpha"], saved);
    expect(issues).toEqual([]);
    expect(scoped.destinations.map(({ id, enabled }) => [id, enabled])).toEqual([
      ["zip-alpha", true],
      ["zip-beta", false],
      ["zip-off", false],
    ]);
    expect(saved.destinations.map(({ enabled }) => enabled)).toEqual([true, true, false]);
  });

  it("limits a destination to one slot when the selector names it", () => {
    const { config: scoped, issues } = scope(["zip-alpha:extra"]);
    expect(issues).toEqual([]);
    expect(scoped.destinations[0].slots.map(({ id, enabled }) => [id, enabled])).toEqual([
      ["main", false],
      ["extra", true],
    ]);
  });

  it("lets a whole-destination selector win over a slot of the same destination", () => {
    const { config: scoped } = scope(["zip-alpha:extra", "zip-alpha"]);
    expect(scoped.destinations[0].slots.every(({ enabled }) => enabled)).toBe(true);
  });

  it("names the destinations that exist when the selector is unknown", () => {
    const { issues } = scope(["steam"]);
    expect(issues).toEqual([
      expect.objectContaining({
        code: "release.destination.selection.unknown",
        severity: "error",
        params: { destination: "steam", available: "zip-alpha, zip-beta, zip-off" },
      }),
    ]);
    expect(scope(["zip-alpha:nope"]).issues[0]?.code).toBe("release.destination.selection.unknown");
  });

  it("refuses a destination or slot the workflow turned off instead of enabling it", () => {
    expect(scope(["zip-off"]).issues[0]?.code).toBe("release.destination.selection.disabled");
    const source = config();
    source.destinations[0].slots[1].enabled = false;
    expect(scope(["zip-alpha:extra"], source).issues[0]?.code).toBe(
      "release.destination.selection.disabled",
    );
  });

  it("reports a destination this installation cannot reach rather than shipping to nothing", () => {
    vi.stubEnv("PIPELAB_CLOUD_WORKER_URL", "");
    const source = config();
    source.destinations.push({
      id: "cloud",
      provider: "@pipelab/pipelab-cloud/destination",
      enabled: true,
      config: {},
      slots: [
        { id: "main", enabled: true, input: { buildId: "alpha", targetId: "zip" }, config: {} },
      ],
    });
    expect(scope(["cloud"], source).issues).toEqual([
      expect.objectContaining({ code: "release.destination.selection.unavailable" }),
    ]);
  });
});

describe("prepareReleaseWorkflow with chosen destinations", () => {
  it("plans only the destinations chosen, and only the builds they consume", () => {
    expect(deliveries(["zip-alpha"])).toEqual(["zip-alpha:main", "zip-alpha:extra"]);
    const { plan } = prepareReleaseWorkflow(config(), "1.0.0", {}, "", ["zip-alpha"]);
    expect(
      plan.producers
        .filter((producer) => producer.targets.some((target) => target.enabled))
        .map(({ id }) => id),
    ).toEqual(["alpha"]);
    const steps = prepareReleaseWorkflow(config(), "1.0.0", {}, "", ["zip-alpha"]).workflow.steps;
    expect(steps.map(({ id }) => id).filter((id) => id.includes("beta"))).toEqual([]);
  });

  it("plans a single slot", () => {
    expect(deliveries(["zip-beta:extra"])).toEqual(["zip-beta:extra"]);
  });

  it("still plans every enabled destination when none is chosen", () => {
    const { workflow } = prepareReleaseWorkflow(config(), "1.0.0", {}, "", []);
    expect(workflow.steps.flatMap((step) => step.delivery?.destinationId ?? [])).toEqual(
      expect.arrayContaining(["zip-alpha", "zip-beta"]),
    );
  });

  it("fails the plan with the selection issue", () => {
    expect(() => prepareReleaseWorkflow(config(), "1.0.0", {}, "", ["steam"])).toThrow(
      WorkflowPlanError,
    );
  });
});
