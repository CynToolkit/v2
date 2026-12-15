import { copyFile, link, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { afterEach, describe, expect, test, vi } from "vitest";
import { ListrTaskState, type ListrTask } from "listr2";
import { createSandbox } from "@pipelab/test-utils";
import { DEFAULT_NODE_VERSION, DEFAULT_PNPM_VERSION } from "@pipelab/constants";
import {
  createReleaseConfig,
  resolveReleaseDefaults,
  RELEASE_HOOK_TASK_ID,
  type Events,
  type ReleaseConfig,
} from "@pipelab/shared";
import type { WorkflowEvent, WorkflowResult } from "@pipelab/workflow-runtime";
import * as coreNode from "@pipelab/core-node";
import {
  BuildHistoryStorage,
  PipelabContext,
  registerWorkflowHandlers,
  useAPI,
} from "@pipelab/core-node";
import {
  engineExecutionOptionPolicy,
  executionInputPolicy,
  releaseHookInputPolicy,
} from "../parity-contracts/workflow-execution";
import {
  createWorkflowListr,
  formatWorkflowStepElapsed,
  runWorkflowCommand,
  rerunWorkflow,
} from "../../../src/commands/workflows";

const status = (listr: ReturnType<typeof createWorkflowListr>, title: string) => {
  const root = listr.tasks[0];
  const stepsGroup = root.subtasks[0];
  return stepsGroup.subtasks.find((task) => task.title === title)?.state;
};

const step = (title: string, task: ListrTask["task"]): ListrTask => ({ title, task });

/** A workflow Ship accepts: it refuses one without an enabled destination. */
const shippableConfig = (
  sandbox: Awaited<ReturnType<typeof createSandbox>>,
  input: Parameters<typeof createReleaseConfig>[0],
): ReleaseConfig => ({
  ...createReleaseConfig(input),
  destinations: [
    {
      id: "zip",
      provider: "@pipelab/core/destination/zip",
      enabled: true,
      config: {},
      slots: [
        {
          id: "zip",
          enabled: true,
          input: { source: true },
          config: { outputPath: join(sandbox.paths.output, "release.zip") },
        },
      ],
    },
  ],
});

/** Settles the ZIP step `shippableConfig` adds, as the real engine would, in a mocked run. */
const completeShippableDelivery = (onEvent?: (event: WorkflowEvent) => void) => {
  const stepId = "release-zip-zip-zip";
  const uses = "@pipelab/core/archive/zip";
  onEvent?.({ type: "step.started", stepId, uses, timestamp: 10 });
  onEvent?.({
    type: "step.completed",
    stepId,
    uses,
    outputs: {},
    artifacts: [],
    duration: 1,
    timestamp: 11,
  });
};

const persistWorkflowFixture = async (
  sandbox: Awaited<ReturnType<typeof createSandbox>>,
  config: ReleaseConfig,
) => {
  const configRoot = join(sandbox.paths.userData, "config");
  await mkdir(join(configRoot, "workflows"), { recursive: true });
  await writeFile(
    join(configRoot, "projects.json"),
    JSON.stringify({
      version: "1.0.0",
      projects: [{ id: config.project, name: "CLI test", description: "" }],
      workflows: [
        {
          id: config.id,
          project: config.project,
          lastModified: "2026-01-01T00:00:00.000Z",
          type: "internal-workflow",
          configName: `workflows/${config.id}`,
        },
      ],
    }),
  );
  await writeFile(join(configRoot, "workflows", `${config.id}.json`), JSON.stringify(config));
};

describe("CLI and IPC workflow execution parity", () => {
  let sandbox: Awaited<ReturnType<typeof createSandbox>> | undefined;

  afterEach(async () => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    await sandbox?.remove();
    sandbox = undefined;
  });

  test("runs the same saved workflow with release hooks through CLI and IPC", async () => {
    sandbox = await createSandbox("workflow-cli-ipc-parity");
    const sourcePath = join(sandbox.path, "source");
    await mkdir(sourcePath, { recursive: true });
    await writeFile(join(sourcePath, "marker.txt"), "same workflow");
    const config = shippableConfig(sandbox, {
      id: "parity-workflow",
      project: "parity-project",
      name: "Parity workflow",
      source: {
        provider: "@pipelab/core/source/folder",
        config: { path: sourcePath },
      },
    });
    const appendZipComment = (text: string, previous = "") => ({
      id: text,
      enabled: true,
      command: `node -e "const fs=require('node:fs');const path=process.env.PIPELAB_ARTIFACT_PATH;const bytes=fs.readFileSync(path);const comment=Buffer.from('${text}');bytes.writeUInt16LE(${previous.length}+comment.length,bytes.length-2-${previous.length});fs.writeFileSync(path,Buffer.concat([bytes,comment]));"`,
    });
    const output = { buildId: "bundle", targetId: "zip" };
    config.builds = [
      {
        id: "bundle",
        type: "bundle",
        engine: "@pipelab/core/bundle",
        config: {},
        inputs: [{ source: true }],
        targets: [{ id: "zip", config: {} }],
        afterBuild: [appendZipComment("built")],
      },
    ];
    config.settings = { holdUploadsForHooks: true };
    const zip = config.destinations[0];
    const verification = { id: "warning", enabled: true, command: 'node -e "process.exit(7)"' };
    zip.beforeDeploy = [appendZipComment("default", "built")];
    zip.afterDeploy = [verification];
    zip.slots[0] = {
      ...zip.slots[0],
      input: output,
    };
    zip.slots.push({
      id: "second",
      enabled: true,
      input: output,
      config: { outputPath: join(sandbox.paths.output, "second.zip") },
      beforeDeploy: [appendZipComment("second", "built")],
    });
    zip.slots.push({
      id: "skip",
      enabled: true,
      input: output,
      config: { outputPath: join(sandbox.paths.output, "skip.zip") },
      beforeDeployMode: "skip",
      beforeDeploy: [verification],
    });
    await persistWorkflowFixture(sandbox, config);

    const context = new PipelabContext({ userDataPath: sandbox.paths.userData });
    const nodePath = join(
      context.getThirdPartyPath("node", DEFAULT_NODE_VERSION),
      process.platform === "win32" ? "node.exe" : "bin/node",
    );
    const pnpmPath = join(context.getPackagesPath("pnpm", DEFAULT_PNPM_VERSION), "bin/pnpm.cjs");
    await mkdir(dirname(nodePath), { recursive: true });
    await mkdir(dirname(pnpmPath), { recursive: true });
    await link(process.execPath, nodePath).catch(() => copyFile(process.execPath, nodePath));
    await writeFile(pnpmPath, "fixture runtime");
    const executeSharedWorkflow = coreNode.executeWorkflow;
    let cliResult: WorkflowResult | undefined;
    let cliRunId: string | undefined;
    vi.spyOn(coreNode, "executeWorkflow").mockImplementation(async (context, name, options) => {
      const execution = await executeSharedWorkflow(context, name, options);
      cliResult = execution.result;
      cliRunId = execution.runId;
      return execution;
    });
    await runWorkflowCommand(config.id, { userData: sandbox.paths.userData });

    vi.mocked(coreNode.executeWorkflow).mockRestore();
    registerWorkflowHandlers(context);
    const sentEvents: Array<Events<"workflow:execute">> = [];
    await useAPI()
      .handlers.get("workflow:execute")
      ?.run(
        { sender: "parity-test" },
        {
          value: { name: `workflows/${config.id}`, env: {} },
          send: async (events) => {
            sentEvents.push(events);
          },
        },
      );
    const completion = sentEvents.find(
      (event) => event.type === "end" && event.data.type === "success",
    );
    const ipcResult =
      completion?.type === "end" && completion.data.type === "success"
        ? completion.data.result.result
        : undefined;
    const ipcRunId =
      completion?.type === "end" && completion.data.type === "success"
        ? completion.data.result.runId
        : undefined;
    const comparableSteps = (result: WorkflowResult | undefined) =>
      Object.entries(result?.steps ?? {})
        .sort(([left], [right]) => left.localeCompare(right))
        .map(([id, step]) => [id, step.status, Object.keys(step.outputs).toSorted()]);

    expect(cliResult?.status).toBe("completed");
    const hooks = Object.values(cliResult?.steps ?? {}).filter(
      (step) => step.uses === RELEASE_HOOK_TASK_ID,
    );
    expect(hooks).toHaveLength(4);
    expect(hooks.filter((step) => step.id.includes("afterDeploy"))).toEqual([
      expect.objectContaining({
        status: "completed",
        phases: [
          expect.objectContaining({ warnings: ["afterDeploy command exited with code 7."] }),
        ],
      }),
    ]);
    const deliveredCopies =
      cliResult?.artifacts.filter((artifact) => artifact.stepId.includes("beforeDeploy")) ?? [];
    expect(deliveredCopies).toHaveLength(2);
    const builtCopy = cliResult?.artifacts.find((artifact) =>
      artifact.stepId.includes("afterBuild"),
    );
    expect(builtCopy).toBeDefined();
    expect(cliResult?.deliveries.map((delivery) => delivery.artifactId).sort()).toEqual(
      [...deliveredCopies.map((artifact) => artifact.id), builtCopy?.id].sort(),
    );
    for (const [file, ending] of [
      ["release.zip", "builtdefault"],
      ["second.zip", "builtsecond"],
      ["skip.zip", "built"],
    ]) {
      const bytes = await readFile(join(sandbox.paths.output, file));
      expect(bytes.toString().endsWith(ending)).toBe(true);
    }
    expect(ipcResult?.status).toBe(cliResult?.status);
    expect(comparableSteps(ipcResult)).toEqual(comparableSteps(cliResult));
    if (!cliRunId || !ipcRunId) throw new Error("Expected both hosts to return a workflow run ID.");
    const history = new BuildHistoryStorage(context);
    const cliRun = await history.get(cliRunId);
    const ipcRun = await history.get(ipcRunId);
    expect(cliRun?.metadata?.replay).toMatchObject({
      fingerprint: expect.stringMatching(/^[a-f0-9]{64}$/),
    });
    expect(ipcRun?.metadata?.replay).toEqual(cliRun?.metadata?.replay);
    await expect(
      readFile(
        join(context.getArtifactsPath("workflow", cliRunId), "source", "marker.txt"),
        "utf8",
      ),
    ).resolves.toBe("same workflow");
    await expect(
      readFile(
        join(context.getArtifactsPath("workflow", ipcRunId), "source", "marker.txt"),
        "utf8",
      ),
    ).resolves.toBe("same workflow");
    expect(Object.keys(executionInputPolicy).toSorted()).toEqual([
      "connectionOverrides",
      "connectionValues",
      "destinations",
      "env",
      "name",
      "release",
      "skipPreflight",
    ]);
    expect(engineExecutionOptionPolicy.skipPreflight).toContain("shared");
    expect(Object.keys(releaseHookInputPolicy).sort()).toEqual([
      "afterBuild",
      "afterDeploy",
      "beforeBuild",
      "beforeDeploy",
      "beforeDeployMode",
      "holdUploadsForHooks",
    ]);
    if (!cliRun) throw new Error("Missing CLI run.");
    await expect(rerunWorkflow(cliRun, { dryRun: true })).rejects.toMatchObject({
      code: "REPLAY_UNAVAILABLE",
    });

    zip.afterDeploy = undefined;
    zip.slots.pop();
    zip.beforeDeploy = [verification];
    for (const hold of [true, false]) {
      config.settings.holdUploadsForHooks = hold;
      zip.slots[0].config.outputPath = join(sandbox.paths.output, `blocked-${hold}.zip`);
      zip.slots[1].config.outputPath = join(sandbox.paths.output, `independent-${hold}.zip`);
      const { result } = await executeSharedWorkflow(context, config.id, {
        workflowConfig: config,
      });
      expect(result.status).toBe("completed-with-errors");
      expect(result.steps["release-zip-zip-zip"].status).toBe("skipped");
      expect(result.steps["release-zip-zip-second"].status).toBe(hold ? "skipped" : "completed");
      expect(result.artifacts.some((artifact) => artifact.stepId.includes("afterBuild"))).toBe(
        hold,
      );
      expect(result.artifacts.some((artifact) => artifact.stepId.includes("beforeDeploy"))).toBe(
        !hold,
      );
    }
  });

  test("ships only the chosen destination slot through CLI and IPC, and retries inside that scope", async () => {
    sandbox = await createSandbox("workflow-cli-ipc-destination-scope");
    const sourcePath = join(sandbox.path, "source");
    await mkdir(sourcePath, { recursive: true });
    await writeFile(join(sourcePath, "marker.txt"), "scoped");
    const config = shippableConfig(sandbox, {
      id: "scoped-workflow",
      project: "parity-project",
      name: "Scoped workflow",
      source: { provider: "@pipelab/core/source/folder", config: { path: sourcePath } },
    });
    config.destinations[0].slots.push({
      id: "second",
      enabled: true,
      input: { source: true },
      config: { outputPath: join(sandbox.paths.output, "second.zip") },
    });
    await persistWorkflowFixture(sandbox, config);
    const savedFingerprint = coreNode.workflowConfigFingerprint(config);
    const exists = (file: string) =>
      readFile(join(sandbox!.paths.output, file)).then(
        () => true,
        () => false,
      );

    const context = new PipelabContext({ userDataPath: sandbox.paths.userData });
    const executeSharedWorkflow = coreNode.executeWorkflow;
    let cliResult: WorkflowResult | undefined;
    let cliRunId: string | undefined;
    vi.spyOn(coreNode, "executeWorkflow").mockImplementation(async (context, name, options) => {
      const execution = await executeSharedWorkflow(context, name, options);
      cliResult = execution.result;
      cliRunId = execution.runId;
      return execution;
    });
    await runWorkflowCommand(config.id, {
      userData: sandbox.paths.userData,
      destination: ["zip:second"],
    });
    vi.mocked(coreNode.executeWorkflow).mockRestore();
    expect(cliResult?.status).toBe("completed");
    expect(cliResult?.deliveries.map((delivery) => delivery.slotId)).toEqual(["second"]);
    expect([await exists("release.zip"), await exists("second.zip")]).toEqual([false, true]);

    await rm(join(sandbox.paths.output, "second.zip"));
    registerWorkflowHandlers(context);
    const sentEvents: Array<Events<"workflow:execute">> = [];
    await useAPI()
      .handlers.get("workflow:execute")
      ?.run(
        { sender: "parity-test" },
        {
          value: { name: `workflows/${config.id}`, env: {}, destinations: ["zip:second"] },
          send: async (events) => {
            sentEvents.push(events);
          },
        },
      );
    const completion = sentEvents.find(
      (event) => event.type === "end" && event.data.type === "success",
    );
    const ipc =
      completion?.type === "end" && completion.data.type === "success"
        ? completion.data.result
        : undefined;
    expect(ipc?.result.status).toBe("completed");
    expect(ipc?.result.deliveries.map((delivery) => delivery.slotId)).toEqual(["second"]);
    expect([await exists("release.zip"), await exists("second.zip")]).toEqual([false, true]);
    if (!cliRunId || !ipc) throw new Error("Expected both hosts to return a workflow run ID.");

    const history = new BuildHistoryStorage(context);
    const cliRun = await history.get(cliRunId);
    const ipcRun = await history.get(ipc.runId);
    // The scope is recorded next to the fingerprint of the saved workflow, not of the narrowed plan.
    expect(cliRun?.metadata?.replay).toMatchObject({
      fingerprint: savedFingerprint,
      destinations: ["zip:second"],
    });
    expect(ipcRun?.metadata?.replay).toEqual(cliRun?.metadata?.replay);

    await rm(join(sandbox.paths.output, "second.zip"));
    if (!cliRun) throw new Error("Missing CLI run.");
    await rerunWorkflow(cliRun, {
      userData: sandbox.paths.userData,
      confirmDeliveries: true,
      json: true,
    });
    expect([await exists("release.zip"), await exists("second.zip")]).toEqual([false, true]);
  });

  test("rejects an unknown destination the same way through CLI and IPC", async () => {
    sandbox = await createSandbox("workflow-cli-ipc-destination-unknown");
    const config = shippableConfig(sandbox, {
      id: "unknown-destination-workflow",
      project: "parity-project",
      name: "Unknown destination workflow",
      source: { provider: "@pipelab/core/source/folder", config: { path: sandbox.paths.input } },
    });
    await persistWorkflowFixture(sandbox, config);
    const message = "No destination named steam in this workflow. Available: zip.";

    await expect(
      runWorkflowCommand(config.id, {
        userData: sandbox.paths.userData,
        skipPersistence: true,
        destination: ["steam"],
      }),
    ).rejects.toThrow(message);

    const context = new PipelabContext({ userDataPath: sandbox.paths.userData });
    registerWorkflowHandlers(context);
    const sentEvents: Array<Events<"workflow:execute">> = [];
    await useAPI()
      .handlers.get("workflow:execute")
      ?.run(
        { sender: "parity-test" },
        {
          value: { name: `workflows/${config.id}`, env: {}, destinations: ["steam"] },
          send: async (events) => {
            sentEvents.push(events);
          },
        },
      );
    const error = sentEvents.find((event) => event.type === "end" && event.data.type === "error");
    expect(error?.type).toBe("end");
    if (error?.type === "end" && error.data.type === "error") {
      expect(error.data.ipcError).toContain(message);
    }
  });

  test("reports the same missing required environment value through CLI and IPC", async () => {
    sandbox = await createSandbox("workflow-cli-ipc-missing-env");
    const variableName = "PIPELAB_PARITY_REQUIRED_SOURCE_PATH";
    vi.stubEnv(variableName, undefined);
    const config = shippableConfig(sandbox, {
      id: "missing-env-workflow",
      project: "parity-project",
      name: "Missing environment workflow",
      source: {
        provider: "@pipelab/core/source/folder",
        config: { path: `\${{ env.${variableName} }}` },
      },
    });
    await persistWorkflowFixture(sandbox, config);

    await expect(
      runWorkflowCommand(config.id, {
        userData: sandbox.paths.userData,
        skipPersistence: true,
      }),
    ).rejects.toThrow(new RegExp(variableName));

    const context = new PipelabContext({ userDataPath: sandbox.paths.userData });
    registerWorkflowHandlers(context);
    const sentEvents: Array<Events<"workflow:execute">> = [];
    await useAPI()
      .handlers.get("workflow:execute")
      ?.run(
        { sender: "parity-test" },
        {
          value: { name: `workflows/${config.id}`, env: {} },
          send: async (events) => {
            sentEvents.push(events);
          },
        },
      );
    const error = sentEvents.find((event) => event.type === "end" && event.data.type === "error");
    expect(error?.type).toBe("end");
    if (error?.type === "end" && error.data.type === "error") {
      expect(error.data.ipcError).toContain(variableName);
    }
  });

  test("refuses to ship a workflow without destinations through CLI and IPC", async () => {
    sandbox = await createSandbox("workflow-cli-ipc-no-destination");
    const config = createReleaseConfig({
      id: "no-destination-workflow",
      project: "parity-project",
      name: "No destination workflow",
      source: { provider: "@pipelab/core/source/folder", config: { path: sandbox.paths.input } },
    });
    await persistWorkflowFixture(sandbox, config);
    const message = "Add an enabled destination before shipping this workflow.";

    await expect(
      runWorkflowCommand(config.id, {
        userData: sandbox.paths.userData,
        skipPersistence: true,
      }),
    ).rejects.toThrow(message);

    const context = new PipelabContext({ userDataPath: sandbox.paths.userData });
    registerWorkflowHandlers(context);
    const sentEvents: Array<Events<"workflow:execute">> = [];
    await useAPI()
      .handlers.get("workflow:execute")
      ?.run(
        { sender: "parity-test" },
        {
          value: { name: `workflows/${config.id}`, env: {} },
          send: async (events) => {
            sentEvents.push(events);
          },
        },
      );
    const error = sentEvents.find((event) => event.type === "end" && event.data.type === "error");
    expect(error?.type).toBe("end");
    if (error?.type === "end" && error.data.type === "error") {
      expect(error.data.ipcError).toContain(message);
    }
  });

  test("reports the same missing required Connection through CLI and IPC", async () => {
    sandbox = await createSandbox("workflow-cli-ipc-missing-connection");
    const config: ReleaseConfig = {
      ...createReleaseConfig({
        id: "missing-connection-workflow",
        project: "parity-project",
        name: "Missing Connection workflow",
        source: {
          provider: "@pipelab/core/source/folder",
          config: { path: sandbox.path },
        },
      }),
      destinations: [
        {
          id: "itch-production",
          provider: "@pipelab/plugin-itch/destination",
          enabled: true,
          config: { accountConnectionId: "itch", project: "pipelab/game" },
          slots: [{ id: "windows", enabled: true, config: { channel: "windows" } }],
        },
      ],
    };
    const resolvedConfig = resolveReleaseDefaults(config, coreNode.buildCoreReleaseRegistry(), {
      host: { platform: process.platform, architecture: process.arch },
    });
    await persistWorkflowFixture(sandbox, resolvedConfig);

    const cliFailure = await runWorkflowCommand(config.id, {
      userData: sandbox.paths.userData,
      skipPersistence: true,
    }).then(
      () => "",
      (error: unknown) => (error instanceof Error ? error.message : String(error)),
    );

    const context = new PipelabContext({ userDataPath: sandbox.paths.userData });
    registerWorkflowHandlers(context);
    const sentEvents: Array<Events<"workflow:execute">> = [];
    await useAPI()
      .handlers.get("workflow:execute")
      ?.run(
        { sender: "parity-test" },
        {
          value: { name: `workflows/${config.id}`, env: {} },
          send: async (events) => {
            sentEvents.push(events);
          },
        },
      );
    const error = sentEvents.find((event) => event.type === "end" && event.data.type === "error");
    const ipcFailure =
      error?.type === "end" && error.data.type === "error" ? error.data.ipcError : "";

    expect(cliFailure).toContain("Required workflow Connection alias is missing: itch");
    expect(ipcFailure).toBe(cliFailure);
  });
});

describe("workflow CLI result output", () => {
  let sandbox: Awaited<ReturnType<typeof createSandbox>> | undefined;

  afterEach(async () => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    await sandbox?.remove();
    sandbox = undefined;
  });

  test("dry-runs a Release Workflow JSON file without a saved workflow index entry", async () => {
    sandbox = await createSandbox("workflow-file-dry-run");
    const config = shippableConfig(sandbox, {
      id: "portable-release",
      project: "ci-project",
      name: "Portable release",
      source: {
        provider: "@pipelab/core/source/folder",
        config: { path: sandbox.path },
      },
    });
    const workflowFile = join(sandbox.path, "release.json");
    await writeFile(workflowFile, JSON.stringify(config));
    const output = vi.spyOn(console, "log").mockImplementation(() => undefined);

    await runWorkflowCommand(workflowFile, {
      userData: sandbox.paths.userData,
      dryRun: true,
    });

    expect(output).toHaveBeenCalledWith(
      `Dry run for ${workflowFile}: 0 build profile(s), 1 destination(s)`,
    );
  });

  test.each([
    { description: "ID", id: "nightly.json", name: "Nightly" },
    { description: "name", id: "nightly-release", name: "nightly.json" },
  ])("runs a saved workflow when its $description ends in .json", async ({ id, name }) => {
    sandbox = await createSandbox(`workflow-saved-${id.replaceAll(".", "-")}`);
    const config = shippableConfig(sandbox, {
      id,
      project: "cli-project",
      name,
      source: { provider: "@pipelab/core/source/folder", config: { path: sandbox.path } },
    });
    await persistWorkflowFixture(sandbox, config);
    const identifier = id.endsWith(".json") ? id : name;
    const output = vi.spyOn(console, "log").mockImplementation(() => undefined);

    await runWorkflowCommand(identifier, {
      userData: sandbox.paths.userData,
      dryRun: true,
    });

    expect(output).toHaveBeenCalledWith(
      `Dry run for ${identifier}: 0 build profile(s), 1 destination(s)`,
    );
  });

  test("preserves a portable workflow ID ending in .json at the runtime boundary", async () => {
    sandbox = await createSandbox("workflow-file-id-json-suffix");
    const sourceDirectory = join(sandbox.path, "source");
    await mkdir(sourceDirectory);
    await writeFile(join(sourceDirectory, "game.txt"), "game");
    const config = shippableConfig(sandbox, {
      id: "portable-release.json",
      project: "ci-project",
      name: "Portable release",
      source: {
        provider: "@pipelab/core/source/folder",
        config: { path: sourceDirectory },
      },
    });
    const workflowFile = join(sandbox.path, "release.json");
    await writeFile(workflowFile, JSON.stringify(config));
    const result: WorkflowResult = {
      status: "completed",
      outputs: {},
      artifacts: [],
      deliveries: [],
      steps: {
        "release-folder-source": {
          id: "release-folder-source",
          uses: "filesystem:copy",
          status: "completed",
          outputs: {},
          artifacts: [],
          startedAt: 0,
          completedAt: 1,
          duration: 1,
        },
      },
    };
    let submittedName: string | undefined;
    let submittedConfig: unknown;
    vi.spyOn(coreNode, "executeWorkflow").mockImplementation(async (_context, name, options) => {
      submittedName = name;
      submittedConfig = options?.workflowConfig;
      options?.onEvent?.({
        type: "step.started",
        stepId: "release-folder-source",
        uses: "filesystem:copy",
        timestamp: 1,
      });
      options?.onEvent?.({
        type: "step.completed",
        stepId: "release-folder-source",
        uses: "filesystem:copy",
        outputs: {},
        artifacts: [],
        duration: 1,
        timestamp: 2,
      });
      completeShippableDelivery(options?.onEvent);
      return { result, safeResult: result, runId: "run-json-suffix" };
    });

    await runWorkflowCommand(workflowFile, { userData: sandbox.paths.userData });

    expect(submittedName).toBe("workflows/portable-release.json.json");
    expect(submittedConfig).toEqual(config);
  });

  test("renders and settles nested phase tasks from runtime events", async () => {
    sandbox = await createSandbox("workflow-cli-phases");
    const config = shippableConfig(sandbox, {
      id: "phase-workflow",
      project: "cli-project",
      name: "Phase workflow",
      source: { provider: "@pipelab/core/source/folder", config: { path: sandbox.path } },
    });
    await persistWorkflowFixture(sandbox, config);
    const originalPrepare = coreNode.prepareReleaseWorkflow;
    const prepare = vi.spyOn(coreNode, "prepareReleaseWorkflow");
    prepare.mockImplementation((flow) => {
      const prepared = originalPrepare(flow);
      return {
        ...prepared,
        workflow: {
          ...prepared.workflow,
          steps: prepared.workflow.steps.map((candidate, index) =>
            index === 0
              ? {
                  ...candidate,
                  phases: [
                    { id: "prepare", title: "Prepare" },
                    { id: "install", title: "Install" },
                    { id: "package", title: "Package" },
                  ],
                }
              : candidate,
          ),
        },
      };
    });
    const result: WorkflowResult = {
      status: "completed",
      outputs: {},
      artifacts: [],
      deliveries: [],
      steps: {},
    };
    const stepId = "release-folder-source";
    const receivedEvents: string[] = [];
    const renderedOutput: string[] = [];
    vi.spyOn(process.stdout, "write").mockImplementation((chunk) => {
      renderedOutput.push(Buffer.isBuffer(chunk) ? chunk.toString() : String(chunk));
      return true;
    });
    vi.spyOn(coreNode, "executeWorkflow").mockImplementation(async (_context, _name, options) => {
      const emit = (event: WorkflowEvent) => {
        receivedEvents.push(event.type);
        options?.onEvent?.(event);
      };
      options?.logger?.info("Downloading Node.js v24.14.1 · 50%");
      emit({ type: "step.started", stepId, uses: "filesystem:copy", timestamp: 1 });
      emit({ type: "phase.started", stepId, phaseId: "prepare", title: "Prepare", timestamp: 2 });
      emit({
        type: "phase.completed",
        stepId,
        phaseId: "prepare",
        message: "Ready",
        duration: 1,
        timestamp: 3,
      });
      emit({
        type: "phase.skipped",
        stepId,
        phaseId: "install",
        reason: "No install needed",
        duration: 0,
        timestamp: 4,
      });
      emit({
        type: "phase.not-reported",
        stepId,
        phaseId: "package",
        title: "Package",
        timestamp: 5,
      });
      emit({
        type: "step.completed",
        stepId,
        uses: "filesystem:copy",
        outputs: {},
        artifacts: [],
        duration: 1,
        timestamp: 6,
      });
      completeShippableDelivery(options?.onEvent);
      return { result, safeResult: result, runId: "phase-run" };
    });

    await runWorkflowCommand(config.id, { userData: sandbox.paths.userData });

    expect(receivedEvents).toEqual([
      "step.started",
      "phase.started",
      "phase.completed",
      "phase.skipped",
      "phase.not-reported",
      "step.completed",
    ]);
    const rendered = renderedOutput.join("");
    expect(rendered).toContain("Runtime ready");
    expect(rendered).toContain("Prepare");
    expect(rendered).toContain("Install");
    expect(rendered).toContain("Package");
    expect(rendered).toContain("Skipped: No install needed");
    expect(rendered).toContain("Not reported");
    expect(rendered).toContain("SKIPPED");
  });

  test("warns about literal Connection values before returning from dry-run", async () => {
    sandbox = await createSandbox("workflow-dry-run-literal-warning");
    const config = shippableConfig(sandbox, {
      id: "portable-release",
      project: "ci-project",
      name: "Portable release",
      source: {
        provider: "@pipelab/core/source/folder",
        config: { path: sandbox.path },
      },
    });
    const workflowFile = join(sandbox.path, "release.json");
    await writeFile(workflowFile, JSON.stringify(config));
    const warning = vi.spyOn(console, "warn").mockImplementation(() => undefined);

    await runWorkflowCommand(workflowFile, {
      userData: sandbox.paths.userData,
      dryRun: true,
      connection: ["publish.apiKey=literal:secret-value"],
    });

    expect(warning).toHaveBeenCalledWith(
      "Warning: literal --connection values may appear in shell history and process listings. Use env:VARIABLE for secrets.",
    );
    expect(warning.mock.calls.flat().join(" ")).not.toContain("secret-value");
  });

  test("reports a missing JSON workflow file with a direct path error", async () => {
    sandbox = await createSandbox("workflow-file-missing");
    const workflowFile = join(sandbox.path, "missing.json");

    await expect(
      runWorkflowCommand(workflowFile, {
        userData: sandbox.paths.userData,
        dryRun: true,
      }),
    ).rejects.toThrow(`Workflow file '${workflowFile}' was not found.`);
  });

  test("reports malformed workflow JSON with file context", async () => {
    sandbox = await createSandbox("workflow-file-invalid-json");
    const workflowFile = join(sandbox.path, "release.json");
    await writeFile(workflowFile, "{ invalid");

    await expect(
      runWorkflowCommand(workflowFile, {
        userData: sandbox.paths.userData,
        dryRun: true,
      }),
    ).rejects.toThrow(`Workflow file '${workflowFile}' is not valid JSON`);
  });

  test("rejects an unsupported workflow file schema with file context", async () => {
    sandbox = await createSandbox("workflow-file-unsupported-schema");
    const workflowFile = join(sandbox.path, "release.json");
    await writeFile(
      workflowFile,
      JSON.stringify({
        version: "99.0.0",
        id: "portable-release",
        project: "ci-project",
        name: "Portable release",
        source: { provider: "@pipelab/core/source/folder", config: { path: sandbox.path } },
        builds: [],
        destinations: [],
      }),
    );

    await expect(
      runWorkflowCommand(workflowFile, {
        userData: sandbox.paths.userData,
        dryRun: true,
      }),
    ).rejects.toThrow(`Workflow file '${workflowFile}' is not a supported Release Workflow`);
  });

  test("reports an unknown source provider in a portable workflow file", async () => {
    sandbox = await createSandbox("workflow-file-unknown-source");
    const config = createReleaseConfig({
      id: "portable-release",
      project: "ci-project",
      name: "Portable release",
      source: { provider: "missing/source", config: {} },
    });
    const workflowFile = join(sandbox.path, "release.json");
    await writeFile(workflowFile, JSON.stringify(config));

    await expect(
      runWorkflowCommand(workflowFile, {
        userData: sandbox.paths.userData,
        dryRun: true,
      }),
    ).rejects.toThrow("Unknown source provider: missing/source");
  });

  test("rejects a missing relative source path before workflow execution", async () => {
    sandbox = await createSandbox("workflow-file-invalid-source");
    const config = createReleaseConfig({
      id: "portable-release",
      project: "ci-project",
      name: "Portable release",
      source: {
        provider: "@pipelab/core/source/folder",
        config: { path: "./missing-source" },
      },
    });
    const workflowFile = join(sandbox.path, "release.json");
    await writeFile(workflowFile, JSON.stringify(config));

    await expect(
      runWorkflowCommand(workflowFile, {
        userData: sandbox.paths.userData,
        dryRun: true,
      }),
    ).rejects.toThrow(
      `Workflow source path does not exist: ${join(sandbox.path, "missing-source")}`,
    );
  });

  test("resolves relative provider paths against the workflow file directory", async () => {
    sandbox = await createSandbox("workflow-file-relative-source");
    const config = shippableConfig(sandbox, {
      id: "portable-release",
      project: "ci-project",
      name: "Portable release",
      source: {
        provider: "@pipelab/core/source/folder",
        config: { path: "./source" },
      },
    });
    const workflowFile = join(sandbox.path, "release.json");
    const outputFile = join(sandbox.path, "dry-run.json");
    await mkdir(join(sandbox.path, "source"));
    await writeFile(workflowFile, JSON.stringify(config));

    await runWorkflowCommand(workflowFile, {
      userData: sandbox.paths.userData,
      dryRun: true,
      output: outputFile,
    });

    const output = JSON.parse(await readFile(outputFile, "utf8"));
    expect(output.config.source.config.path).toBe(join(sandbox.path, "source"));
  });

  test("runs a workflow file with an environment reference inside its relative source path", async () => {
    sandbox = await createSandbox("workflow-file-embedded-environment-path");
    const sourceDirectory = join(sandbox.path, "builds", "release");
    await mkdir(sourceDirectory, { recursive: true });
    await writeFile(join(sourceDirectory, "game.txt"), "game");
    const config = shippableConfig(sandbox, {
      id: "portable-release",
      project: "ci-project",
      name: "Portable release",
      source: {
        provider: "@pipelab/core/source/folder",
        config: { path: "./builds/${{ env.BUILD_VERSION }}" },
      },
    });
    const workflowFile = join(sandbox.path, "release.json");
    await writeFile(workflowFile, JSON.stringify(config));
    vi.stubEnv("BUILD_VERSION", "release");
    const result: WorkflowResult = {
      status: "completed",
      outputs: {},
      artifacts: [],
      deliveries: [],
      steps: {
        "release-folder-source": {
          id: "release-folder-source",
          uses: "filesystem:copy",
          status: "completed",
          outputs: {},
          artifacts: [],
          startedAt: 0,
          completedAt: 1,
          duration: 1,
        },
      },
    };
    let submittedConfig: unknown;
    vi.spyOn(coreNode, "executeWorkflow").mockImplementation(
      async (_context, _configName, options) => {
        submittedConfig = options?.workflowConfig;
        options?.onEvent?.({
          type: "step.started",
          stepId: "release-folder-source",
          uses: "filesystem:copy",
          timestamp: 1,
        });
        options?.onEvent?.({
          type: "step.completed",
          stepId: "release-folder-source",
          uses: "filesystem:copy",
          outputs: {},
          artifacts: [],
          duration: 1,
          timestamp: 2,
        });
        completeShippableDelivery(options?.onEvent);
        return { result, safeResult: result, runId: "run-embedded-environment-path" };
      },
    );

    await runWorkflowCommand(workflowFile, { userData: sandbox.paths.userData });

    expect(submittedConfig).toMatchObject({
      source: {
        config: {
          path: join(sandbox.path, "builds", "${{ env.BUILD_VERSION }}"),
        },
      },
    });
  });

  test("submits a portable workflow file and its Connection mappings to shared execution", async () => {
    sandbox = await createSandbox("workflow-file-run");
    const config = shippableConfig(sandbox, {
      id: "portable-release",
      project: "ci-project",
      name: "Portable release",
      source: {
        provider: "@pipelab/core/source/folder",
        config: { path: sandbox.path },
      },
    });
    const workflowFile = join(sandbox.path, "release.json");
    await writeFile(workflowFile, JSON.stringify(config));
    const result: WorkflowResult = {
      status: "completed",
      outputs: {},
      artifacts: [],
      deliveries: [],
      steps: {
        "release-folder-source": {
          id: "release-folder-source",
          uses: "filesystem:copy",
          status: "completed",
          outputs: {},
          artifacts: [],
          startedAt: 0,
          completedAt: 1,
          duration: 1,
        },
      },
    };
    let submittedConfig: unknown;
    let submittedOverrides: unknown;
    vi.spyOn(coreNode, "executeWorkflow").mockImplementation(
      async (_context, _configName, options) => {
        submittedConfig = options?.workflowConfig;
        submittedOverrides = options?.connectionOverrides;
        options?.onEvent?.({
          type: "step.started",
          stepId: "release-folder-source",
          uses: "filesystem:copy",
          timestamp: 1,
        });
        options?.onEvent?.({
          type: "step.completed",
          stepId: "release-folder-source",
          uses: "filesystem:copy",
          outputs: {},
          artifacts: [],
          duration: 1,
          timestamp: 2,
        });
        completeShippableDelivery(options?.onEvent);
        return { result, safeResult: result, runId: "run-portable-file" };
      },
    );

    await runWorkflowCommand(workflowFile, {
      userData: sandbox.paths.userData,
      connection: ["itch-production.apiKey=env:CI_ITCH_KEY"],
    });

    expect(submittedConfig).toEqual(config);
    expect(submittedOverrides).toEqual([
      {
        alias: "itch-production",
        field: "apiKey",
        value: { kind: "environment", name: "CI_ITCH_KEY" },
      },
    ]);
  });

  test("writes the redacted run result instead of artifact paths containing environment values", async () => {
    sandbox = await createSandbox("workflow-result-output");
    const config = shippableConfig(sandbox, {
      id: "workflow-output",
      project: "main",
      name: "Workflow output",
      source: {
        provider: "@pipelab/core/source/folder",
        config: { path: "${{ env.PRIVATE_ARTIFACT_PATH }}" },
      },
    });
    const configRoot = join(sandbox.paths.userData, "config");
    await mkdir(join(configRoot, "workflows"), { recursive: true });
    await writeFile(
      join(configRoot, "projects.json"),
      JSON.stringify({
        version: "1.0.0",
        projects: [{ id: "main", name: "Main", description: "CLI output test" }],
        workflows: [
          {
            id: config.id,
            project: "main",
            lastModified: "2026-01-01T00:00:00.000Z",
            type: "internal-workflow",
            configName: `workflows/${config.id}`,
          },
        ],
      }),
    );
    await writeFile(join(configRoot, "workflows", `${config.id}.json`), JSON.stringify(config));

    const secretPath = "/private/artifacts/client-token";
    const rawArtifact = { name: "published", path: secretPath };
    const safeArtifact = { name: "published", path: "[REDACTED]" };
    const makeResult = (artifact: typeof rawArtifact): WorkflowResult => ({
      status: "completed",
      outputs: {},
      artifacts: [artifact],
      deliveries: [],
      steps: {
        "release-folder-source": {
          id: "release-folder-source",
          uses: "filesystem:copy",
          status: "completed",
          outputs: {},
          artifacts: [artifact],
          startedAt: 0,
          completedAt: 1,
          duration: 1,
        },
      },
    });
    const result = makeResult(rawArtifact);
    const safeResult = makeResult(safeArtifact);
    vi.spyOn(coreNode, "executeWorkflow").mockImplementation(
      async (_context, _configName, options) => {
        options?.onEvent?.({
          type: "step.started",
          stepId: "release-folder-source",
          uses: "filesystem:copy",
          timestamp: 1,
        });
        options?.onEvent?.({
          type: "step.completed",
          stepId: "release-folder-source",
          uses: "filesystem:copy",
          outputs: {},
          artifacts: [safeArtifact],
          duration: 1,
          timestamp: 2,
        });
        completeShippableDelivery(options?.onEvent);
        return { result, safeResult, runId: "run-output-test" };
      },
    );

    const outputPath = join(sandbox.path, "workflow-result.json");
    await runWorkflowCommand(config.id, {
      userData: sandbox.paths.userData,
      output: outputPath,
    });

    const output = await readFile(outputPath, "utf8");
    expect(output).not.toContain(secretPath);
    expect(JSON.parse(output)).toEqual({ result: safeResult, runId: "run-output-test" });
  });

  test("forwards run-scoped connection overrides to shared workflow execution", async () => {
    sandbox = await createSandbox("workflow-connection-overrides");
    const config = shippableConfig(sandbox, {
      id: "workflow-connections",
      project: "main",
      name: "Workflow connections",
      source: { provider: "@pipelab/core/source/folder", config: { path: "/source" } },
    });
    const configRoot = join(sandbox.paths.userData, "config");
    await mkdir(join(configRoot, "workflows"), { recursive: true });
    await writeFile(
      join(configRoot, "projects.json"),
      JSON.stringify({
        version: "1.0.0",
        projects: [{ id: "main", name: "Main", description: "CLI connection test" }],
        workflows: [
          {
            id: config.id,
            project: "main",
            lastModified: "2026-01-01T00:00:00.000Z",
            type: "internal-workflow",
            configName: `workflows/${config.id}`,
          },
        ],
      }),
    );
    await writeFile(join(configRoot, "workflows", `${config.id}.json`), JSON.stringify(config));

    const connectionOverrides = ["itch-release.apiKey=literal:cli-local-secret"];
    const result: WorkflowResult = {
      status: "completed",
      outputs: {},
      artifacts: [],
      deliveries: [],
      steps: {
        "release-folder-source": {
          id: "release-folder-source",
          uses: "filesystem:copy",
          status: "completed",
          outputs: {},
          artifacts: [],
          startedAt: 0,
          completedAt: 1,
          duration: 1,
        },
      },
    };
    let receivedOverrides: unknown;
    const warning = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    vi.spyOn(coreNode, "executeWorkflow").mockImplementation(
      async (_context, _configName, options) => {
        receivedOverrides = options?.connectionOverrides;
        options?.onEvent?.({
          type: "step.started",
          stepId: "release-folder-source",
          uses: "filesystem:copy",
          timestamp: 1,
        });
        options?.onEvent?.({
          type: "step.completed",
          stepId: "release-folder-source",
          uses: "filesystem:copy",
          outputs: {},
          artifacts: [],
          duration: 1,
          timestamp: 2,
        });
        completeShippableDelivery(options?.onEvent);
        return { result, safeResult: result, runId: "run-connection-test" };
      },
    );

    await runWorkflowCommand(config.id, {
      userData: sandbox.paths.userData,
      connection: connectionOverrides,
    });

    expect(receivedOverrides).toEqual([
      {
        alias: "itch-release",
        field: "apiKey",
        value: { kind: "literal", value: "cli-local-secret" },
      },
    ]);
    expect(warning).toHaveBeenCalledWith(expect.stringContaining("shell history"));
    expect(JSON.stringify(warning.mock.calls)).not.toContain("cli-local-secret");
  });
});

describe("workflow CLI task durations", () => {
  test("formats durations in milliseconds and seconds", () => {
    expect(formatWorkflowStepElapsed(742)).toBe("742 ms");
    expect(formatWorkflowStepElapsed(12_345)).toBe("12.35 s");
  });
});

describe("workflow CLI task statuses", () => {
  test("shows the final run-history row and its elapsed time", async () => {
    let finishExecution!: () => void;
    const execution = new Promise<void>((resolve) => {
      finishExecution = resolve;
    });
    const listr = createWorkflowListr("Release", [], execution);
    const run = listr.run();

    await new Promise((resolve) => setTimeout(resolve, 150));
    expect(listr.tasks[0]?.subtasks[1]?.title).toMatch(/^Finalizing · /);
    finishExecution();
    await run;
    expect(listr.tasks[0]?.subtasks[1]?.title).toMatch(/^Finalizing · /);
  });

  test("reports a single failed step and failed workflow", async () => {
    const failedStep = Promise.reject(new Error("hook failed"));
    const listr = createWorkflowListr("Release", [step("Hook", () => failedStep)], failedStep);

    await expect(listr.run()).rejects.toThrow("hook failed");

    expect(status(listr, "Hook")).toBe(ListrTaskState.FAILED);
    expect(listr.tasks[0].state).toBe(ListrTaskState.FAILED);
  });

  test("keeps a delayed successful sibling successful when a step fails", async () => {
    const failed = new Promise<never>((_resolve, reject) =>
      setTimeout(() => reject(new Error("hook failed")), 5),
    );
    const successful = new Promise<void>((resolve) => setTimeout(resolve, 25));
    const execution = Promise.allSettled([failed, successful]).then(() => {
      throw new Error("hook failed");
    });
    const listr = createWorkflowListr(
      "Release",
      [step("Hook", () => failed), step("Other step", () => successful)],
      execution,
    );

    await expect(listr.run()).rejects.toThrow("hook failed");

    expect(status(listr, "Hook")).toBe(ListrTaskState.FAILED);
    expect(status(listr, "Other step")).toBe(ListrTaskState.COMPLETED);
    expect(listr.tasks[0].state).toBe(ListrTaskState.FAILED);
  });

  test("reports successful steps and preserves skipped status", async () => {
    const listr = createWorkflowListr(
      "Release",
      [
        step("Build", async () => undefined),
        step("Blocked delivery", (_context, task) => {
          task.task.state$ = ListrTaskState.SKIPPED;
        }),
      ],
      Promise.resolve(),
    );

    await listr.run();

    expect(status(listr, "Build")).toBe(ListrTaskState.COMPLETED);
    expect(status(listr, "Blocked delivery")).toBe(ListrTaskState.SKIPPED);
    expect(listr.tasks[0].state).toBe(ListrTaskState.COMPLETED);
  });

  test("settles a waiting step when execution rejects before emitting step events", async () => {
    let releaseStep!: () => void;
    const waitingStep = new Promise<void>((resolve) => {
      releaseStep = resolve;
    });
    const execution = Promise.reject(new Error("runtime failed before step events"));
    const listr = createWorkflowListr(
      "Release",
      [
        step("Not started", async (_context, task) => {
          await waitingStep;
          task.task.state$ = ListrTaskState.SKIPPED;
        }),
      ],
      execution,
      undefined,
      () => releaseStep(),
    );

    await expect(listr.run()).rejects.toThrow("runtime failed before step events");

    expect(status(listr, "Not started")).toBe(ListrTaskState.SKIPPED);
    expect(listr.tasks[0].state).toBe(ListrTaskState.FAILED);
  });
});
