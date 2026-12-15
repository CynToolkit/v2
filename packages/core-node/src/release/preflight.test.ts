import { describe, expect, it } from "vitest";
import type {
  PreflightResult,
  ProviderDefinition,
  ReleaseConfig,
  ReleaseRegistry,
} from "@pipelab/shared";
import type { Workflow, WorkflowValueResolver } from "@pipelab/workflow-runtime";
import type { ProviderServices } from "../workflow-tasks";
import {
  listPreflightDestinations,
  PreflightFailedError,
  runPreflights,
  type PreflightHooks,
} from "./preflight";
import { partialDouble } from "@pipelab/shared/test-doubles";

const workflow: Workflow = partialDouble<Workflow>({
  steps: [
    {
      id: "a",
      uses: "task:a",
      with: { accountConnectionId: "acct" },
      delivery: { destinationId: "d1", slotId: "s1", artifact: { stepId: "b", outputId: "o" } },
    },
    {
      id: "a2",
      uses: "task:a",
      with: { accountConnectionId: "acct" },
      delivery: { destinationId: "d1", slotId: "s2", artifact: { stepId: "b", outputId: "o" } },
    },
    {
      id: "c",
      uses: "task:c",
      delivery: { destinationId: "d2", slotId: "s1", artifact: { stepId: "b", outputId: "o" } },
    },
    { id: "build", uses: "task:build" },
  ],
});

const config = partialDouble<ReleaseConfig>({
  destinations: [
    { id: "d1", provider: "dest.a", name: "Main", enabled: true, config: {}, slots: [] },
    { id: "d2", provider: "dest.c", enabled: true, config: {}, slots: [] },
  ],
});
const registry = partialDouble<ReleaseRegistry>({
  destinations: [
    { id: "dest.a", label: "Alpha" },
    { id: "dest.c", label: "Gamma" },
  ],
});

const providers = (calls: string[]) =>
  partialDouble<readonly ProviderDefinition<ProviderServices>[]>([
    {
      preflights: {
        "task:a": async () => {
          calls.push("a");
          return { status: "failed", message: "key rejected" } as const;
        },
        "task:c": async () => {
          throw new Error("offline");
        },
      },
    },
  ]);

const resolver = {
  connectionValues: {},
  resolveInputs: (step) => (step.with ?? {}) as Record<string, unknown>,
  redactString: (value: string) => value,
  redactObject: <T>(value: T) => value,
} as WorkflowValueResolver;

describe("destination preflight", () => {
  it("checks each destination once, names it and treats a throwing check as unverifiable", async () => {
    const calls: string[] = [];
    const outcomes = await runPreflights({
      workflow,
      config,
      providers: providers(calls),
      registry,
      connectionRequirements: [],
      valueResolver: resolver,
      services: {} as ProviderServices,
    });
    expect(calls).toEqual(["a"]);
    expect(outcomes.map(({ destination, result }) => [destination, result.status])).toEqual([
      ["Alpha — Main", "failed"],
      ["Gamma", "unverifiable"],
    ]);
    expect(new PreflightFailedError(outcomes).message).toBe(
      "Preflight failed — nothing was run.\n• Alpha — Main: key rejected",
    );
  });

  it("lists the destinations a dry run would check", () => {
    expect(
      listPreflightDestinations({
        workflow,
        config,
        providers: providers([]),
        registry,
        connectionRequirements: [],
      }),
    ).toEqual(["Alpha — Main", "Gamma"]);
  });
});

describe("connection preflight", () => {
  const requirement = (alias: string) => ({
    alias,
    required: true,
    fields: [],
    providerId: "plugin.x",
    integrationName: "X Account",
  });
  const connectionWorkflow = partialDouble<Workflow>({
    steps: [
      {
        id: "a",
        uses: "task:a",
        with: { accountConnectionId: "acct" },
        delivery: { destinationId: "d1", slotId: "s1", artifact: { stepId: "b", outputId: "o" } },
      },
      {
        id: "a2",
        uses: "task:a",
        with: { accountConnectionId: "acct2" },
        delivery: { destinationId: "d1", slotId: "s2", artifact: { stepId: "b", outputId: "o" } },
      },
      { id: "b", uses: "task:b", with: { accountConnectionId: "acct" } },
    ],
  });
  const connectionConfig = partialDouble<ReleaseConfig>({ destinations: [] });
  const connectionRegistry = partialDouble<ReleaseRegistry>({ destinations: [] });
  const run = (
    result: PreflightResult,
    checks: string[],
    tests: string[],
    hooks?: PreflightHooks,
  ) =>
    runPreflights({
      hooks,
      workflow: connectionWorkflow,
      config: connectionConfig,
      registry: connectionRegistry,
      connectionRequirements: [requirement("acct"), requirement("acct2")],
      providers: partialDouble<readonly ProviderDefinition<ProviderServices>[]>([
        {
          id: "plugin.x",
          connectionTests: {
            "plugin.x": async ({ values }: { values: Record<string, string> }) => {
              tests.push(values.user);
              return result;
            },
          },
          preflights: {
            "task:a": async () => {
              checks.push("a");
              return undefined;
            },
            "task:b": async () => {
              checks.push("b");
              return { status: "verified" } as const;
            },
          },
        },
      ]),
      valueResolver: {
        ...resolver,
        // Two aliases, one set of credentials: one connection.
        connectionValues: { acct: { user: "u" }, acct2: { user: "u" } },
      } as WorkflowValueResolver,
      services: {} as ProviderServices,
    });

  it("tests a connection once, however many steps or aliases use it", async () => {
    const tests: string[] = [];
    const checks: string[] = [];
    const outcomes = await run({ status: "verified" }, checks, tests);
    expect(tests).toEqual(["u"]);
    expect(checks).toEqual(["a", "b"]);
    // The connection is reported on the first step that uses it; a check with nothing to add is not.
    expect(outcomes.map(({ stepId, destination }) => [stepId, destination])).toEqual([
      ["a", "X Account (acct)"],
      ["b", "task:b"],
    ]);
  });

  it("reports each connection's result once, with the values it was tested for", async () => {
    const tested: unknown[] = [];
    await run({ status: "failed", message: "rejected" }, [], [], {
      connectionTested: (connection, result) => void tested.push([connection, result.status]),
    });
    expect(tested).toEqual([[{ pluginName: "plugin.x", values: { user: "u" } }, "failed"]]);
  });

  it("does not check the destinations of a connection that failed", async () => {
    const checks: string[] = [];
    const outcomes = await run({ status: "failed", message: "rejected" }, checks, []);
    expect(checks).toEqual([]);
    expect(outcomes.map(({ stepId, result }) => [stepId, result.status])).toEqual([
      ["a", "failed"],
    ]);
    expect(new PreflightFailedError(outcomes).message).toContain("X Account (acct): rejected");
  });
});
