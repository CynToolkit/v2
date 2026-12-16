import {
  PipelabContext,
  checkWorkflowReadiness,
  workflowConfigFingerprint,
  WorkflowPlanError,
  type ExecuteWorkflowOptions,
  executeWorkflow,
  ReleasePersistence,
  buildCoreReleaseRegistry,
  loadStrictProjects,
  prepareReleaseWorkflow,
  scopeWorkflowDestinations,
  listPreflightDestinations,
  workflowForRun,
  builtInProviders,
} from "@pipelab/core-node";
import {
  parseReleaseConfig,
  ReleaseConfigParseError,
  RELEASE_BEFORE_BUILD_TASK_ID,
  RELEASE_HOOK_TASK_ID,
  type BuildHistoryEntry,
  type ReleaseConfig,
  type ReleaseFieldDefinition,
  type SaveLocationWorkflow,
} from "@pipelab/shared";
import * as p from "@clack/prompts";
import { cleanseAnsi, Listr, ListrTaskState, type ListrTask } from "listr2";
import type { WorkflowListrTask } from "./workflows.types";
import type { WorkflowEvent } from "@pipelab/workflow-runtime";
import { Option } from "commander";
import { readFile, stat } from "node:fs/promises";
import { dirname, isAbsolute, resolve } from "node:path";
import { getDefaultUserDataPath } from "../paths";
import { parseWorkflowConnectionOverrides } from "./workflow-connection-overrides";
import { createWorkflowTaskGroups, type WorkflowStepTask } from "./workflow-task-groups";
import { formatWorkflowStepProgress, workflowStepTitle } from "./workflow-task-title";
import { createWorkflowTaskOutputBuffer, workflowTaskOutputLines } from "./workflow-task-output";
import type { RunWorkflowCommandOptions, RunCompletion, WorkflowLogs } from "./workflows.types";
import { CliError, writeJson } from "../output";
import { formatElapsed, ink, printTable, statusLabel } from "../terminal";
import { startWorkflowWorker, type WorkflowWorkerRequest } from "./workflow-worker";
import { shareLinksOf } from "./share-links";
import type { UserDataOptions } from "./options.types";
import type { ForcedUserDataOptions } from "./options.types";

export const formatWorkflowStepElapsed = formatElapsed;

const workflowTaskOutputLineLimit = 1;
const workflowPhaseOutputLine = (line: string) => {
  const characters = Array.from(line);
  const maxLength = Math.max(1, (process.stdout.columns || 80) - 20);
  return characters.length > maxLength ? `${characters.slice(0, maxLength - 1).join("")}…` : line;
};

const contextFor = (userDataPath = getDefaultUserDataPath()) =>
  new PipelabContext({ userDataPath });

export const createWorkflowListr = (
  title: string,
  stepTasks: ListrTask[],
  execution: Promise<unknown>,
  onWorkflowTask: (task: WorkflowListrTask) => void = () => undefined,
  onExecutionFailure: (error: unknown) => void = () => undefined,
  preparationTask?: ListrTask,
) => {
  void execution.catch(onExecutionFailure);
  return new Listr(
    [
      {
        title,
        task: (_ctx: unknown, task: WorkflowListrTask) => {
          onWorkflowTask(task);
          return task.newListr(
            [
              ...(preparationTask ? [preparationTask] : []),
              {
                title: "Workflow steps",
                task: (_ctx: unknown, steps: WorkflowListrTask) =>
                  steps.newListr(stepTasks, {
                    concurrent: true,
                    exitOnError: false,
                    rendererOptions: {
                      collapseErrors: false,
                      collapseSubtasks: false,
                      showErrorMessage: true,
                    },
                  }),
              },
              {
                title: "Finalizing",
                task: async (_ctx: unknown, resultTask: WorkflowListrTask) => {
                  const startedAt = performance.now();
                  const timer = setInterval(() => {
                    resultTask.title = `Finalizing · ${formatWorkflowStepElapsed(performance.now() - startedAt)}`;
                  }, 100);
                  try {
                    await execution;
                  } finally {
                    clearInterval(timer);
                  }
                  resultTask.title = `Finalizing · ${formatWorkflowStepElapsed(performance.now() - startedAt)}`;
                },
              },
            ],
            {
              concurrent: false,
              exitOnError: true,
              rendererOptions: {
                collapseErrors: false,
                collapseSubtasks: false,
                showErrorMessage: true,
              },
            },
          );
        },
      },
    ],
    {
      concurrent: true,
      exitOnError: true,
      // Let the workflow engine handle Ctrl+C so it can finish writing run history.
      registerSignalListeners: false,
      rendererOptions: {
        collapseErrors: false,
        collapseSubtasks: false,
        showErrorMessage: true,
      },
    },
  );
};

export const workflowRunOptions = [
  new Option("--user-data <path>", "Custom user-data directory"),
  new Option("-o, --output <path>", "Path to write the result file"),
  new Option("--dry-run", "Validate the workflow without executing deployments"),
  new Option(
    "--skip-persistence",
    "Use temporary files instead of saving run history, outputs, or package/cache data",
  ),
  new Option(
    "--skip-preflight",
    "Run without first checking destination accounts (for offline use); the skip is recorded in the run",
  ),
  new Option(
    "--fail-on-error",
    "Exit nonzero when a deployment fails (default; accepted for compatibility)",
  ),
  new Option("--no-fail-on-error", "Exit zero even when a deployment fails"),
  new Option("-v, --verbose", "Show workflow logs after completion"),
  new Option("--detach", "Return once the persisted run starts"),
  ...workflowReleaseOptions(),
  workflowDestinationOption(),
];

/** Narrows a run, a plan or a check to some of the workflow's destinations without editing it. */
export function workflowDestinationOption() {
  return new Option(
    "--destination <id>",
    "Ship only to this destination, or one slot as id:slot (repeatable); the other destinations and the builds only they need are left out",
  )
    .argParser((value, previous: string[] = []) => [...previous, value])
    .default([]);
}

export function workflowReleaseOptions() {
  return [
    new Option("--release-version <version>", "Release version"),
    new Option("--release-notes <notes>", "Release notes"),
    new Option("--connection <alias.field=VALUE>", "Override a Connection field for this run")
      .argParser((value, previous: string[] = []) => [...previous, value])
      .default([]),
  ];
}

export const workflowUserDataOption = () =>
  new Option("--user-data <path>", "Custom user-data directory");

const workflowEntries = async (context: PipelabContext) => {
  const repo = await loadStrictProjects(context);
  return repo.workflows || [];
};

const findEntry = async (context: PipelabContext, id: string) => {
  const entries = await workflowEntries(context);
  const persistence = new ReleasePersistence(context);
  const matches = entries.filter((entry) => entry.id === id);
  if (!matches.length) {
    for (const entry of entries) {
      const flow = (await persistence.loadWithProject(entry.id, entry.project)).config;
      if (flow.name === id) matches.push(entry);
    }
  }
  if (matches.length > 1)
    throw new CliError(
      "AMBIGUOUS_WORKFLOW",
      `Workflow name "${id}" is ambiguous: ${matches.map((entry) => entry.id).join(", ")}`,
    );
  return matches[0];
};

const loadEntry = async (context: PipelabContext, id: string) => {
  const entry = await findEntry(context, id);
  if (!entry) throw new CliError("WORKFLOW_NOT_FOUND", `Workflow "${id}" not found`);
  return entry;
};

const loadWorkflow = async (context: PipelabContext, entry: SaveLocationWorkflow) =>
  (await new ReleasePersistence(context).loadWithProject(entry.id, entry.project)).config;

const isWorkflowFileArgument = (value: string) =>
  value.startsWith(".") || isAbsolute(value) || value.includes("/") || value.includes("\\");

const resolveConfiguredPaths = (
  fields: ReleaseFieldDefinition[] | undefined,
  values: Record<string, unknown>,
  baseDirectory: string,
) => {
  for (const field of fields ?? []) {
    if (field.type !== "file" && field.type !== "directory") continue;
    const value = values[field.key];
    if (typeof value !== "string" || !value || value.startsWith("${{") || isAbsolute(value))
      continue;
    values[field.key] = resolve(baseDirectory, value);
  }
};

const resolveWorkflowFilePaths = (config: ReleaseConfig, baseDirectory: string) => {
  const registry = buildCoreReleaseRegistry();
  const source = registry.sources.find((candidate) => candidate.id === config.source.provider);
  resolveConfiguredPaths(source?.fields, config.source.config, baseDirectory);

  for (const build of config.builds) {
    const producer = registry.producers.find((candidate) => candidate.id === build.engine);
    resolveConfiguredPaths(producer?.fields, build.config, baseDirectory);
    for (const target of build.targets) {
      const definition = producer?.targets.find((candidate) => candidate.id === target.id);
      resolveConfiguredPaths(definition?.fields, target.config, baseDirectory);
    }
  }

  for (const destination of config.destinations) {
    const definition = registry.destinations.find(
      (candidate) => candidate.id === destination.provider,
    );
    resolveConfiguredPaths(definition?.fields, destination.config, baseDirectory);
    for (const slot of destination.slots) {
      resolveConfiguredPaths(definition?.slotFields, slot.config, baseDirectory);
    }
  }
};

const validateWorkflowSourcePath = async (config: ReleaseConfig) => {
  const source = buildCoreReleaseRegistry().sources.find(
    (candidate) => candidate.id === config.source.provider,
  );
  const field = source?.fields?.find(
    (candidate) =>
      candidate.required && (candidate.type === "file" || candidate.type === "directory"),
  );
  if (!field) return;

  const path = config.source.config[field.key];
  if (typeof path !== "string" || !path || path.includes("${{")) return;

  let info: Awaited<ReturnType<typeof stat>>;
  try {
    info = await stat(path);
  } catch (cause) {
    if (cause && typeof cause === "object" && "code" in cause && cause.code === "ENOENT") {
      throw new Error(`Workflow source path does not exist: ${path}`, { cause: cause });
    }
    const detail = cause instanceof Error ? cause.message : String(cause);
    throw new Error(`Unable to inspect workflow source path '${path}': ${detail}`, {
      cause: cause,
    });
  }
  if (field.type === "file" && !info.isFile())
    throw new Error(`Workflow source file path is not a file: ${path}`);
  if (field.type === "directory" && !info.isDirectory())
    throw new Error(`Workflow source directory path is not a directory: ${path}`);
};

const loadWorkflowFile = async (path: string): Promise<ReleaseConfig> => {
  let contents: string;
  try {
    contents = await readFile(resolve(path), "utf8");
  } catch (cause) {
    if (cause && typeof cause === "object" && "code" in cause && cause.code === "ENOENT") {
      throw new CliError("WORKFLOW_NOT_FOUND", `Workflow file '${path}' was not found.`);
    }
    const detail = cause instanceof Error ? cause.message : String(cause);
    throw new Error(`Unable to read workflow file '${path}': ${detail}`, { cause: cause });
  }

  let value: unknown;
  try {
    value = JSON.parse(contents);
  } catch (cause) {
    const detail = cause instanceof Error ? cause.message : String(cause);
    throw new CliError("INVALID_WORKFLOW", `Workflow file '${path}' is not valid JSON: ${detail}`);
  }

  let config: ReleaseConfig;
  try {
    config = parseReleaseConfig(value);
  } catch (cause) {
    const detail = cause instanceof Error ? cause.message : String(cause);
    throw new CliError(
      "INVALID_WORKFLOW",
      `Workflow file '${path}' is not a supported Release Workflow: ${detail}`,
      cause instanceof ReleaseConfigParseError ? cause.issues : undefined,
    );
  }

  resolveWorkflowFilePaths(config, dirname(resolve(path)));
  await validateWorkflowSourcePath(config);
  return config;
};

const providerLabel = (id?: string) => {
  const segments = id?.split("/");
  return (
    segments?.find((part) => part.startsWith("plugin-"))?.slice("plugin-".length) ??
    segments?.at(-1) ??
    "—"
  );
};

export async function listWorkflowsCommand(options: UserDataOptions = {}) {
  const context = contextFor(options.userData);
  const entries = await workflowEntries(context);
  const persistence = new ReleasePersistence(context);
  const workflows = await Promise.all(
    entries.map(async (entry) => {
      const { config: flow } = await persistence.loadWithProject(entry.id, entry.project);
      return {
        id: entry.id,
        projectId: entry.project,
        name: flow.name,
        source: flow.source?.provider,
        destinations: flow.destinations?.map((item) => item.provider) ?? [],
        lastModified: entry.lastModified,
      };
    }),
  );
  if (options.json) writeJson(workflows);
  else if (!workflows.length) console.log("No workflows found.");
  else
    printTable(
      ["WORKFLOW ID", "LAST MODIFIED", "SOURCE → DESTINATIONS", "WORKFLOW"],
      workflows.map((flow) => [
        ink(flow.id, "dim"),
        flow.lastModified || "—",
        `${providerLabel(flow.source)} → ${flow.destinations.map(providerLabel).join(", ") || "—"}`,
        flow.name || "Unnamed workflow",
      ]),
    );
}

export async function deleteWorkflowCommand(id: string, options: ForcedUserDataOptions) {
  if (!options.force) throw new Error("Deleting a workflow requires the --force flag.");
  const context = contextFor(options.userData);
  const persistence = new ReleasePersistence(context);
  await persistence.delete(id);
  if (options.json) writeJson({ id, deleted: true });
  else console.log(ink(`Deleted workflow "${id}".`, "green"));
}

/** The version the project source declares, when the workflow allows prefilling from it. */
const sourceVersionDefault = async (config: ReleaseConfig): Promise<string | undefined> => {
  if (config.settings?.prefillVersionFromSource === false) return undefined;
  const source = buildCoreReleaseRegistry().sources.find(
    (candidate) => candidate.id === config.source.provider,
  );
  try {
    const inspection = await source?.inspect?.(config.source.config, {
      host: { platform: process.platform, architecture: process.arch },
    });
    return inspection?.version;
  } catch {
    return undefined;
  }
};

/** Ask for the release version and notes that were not passed as flags; only on a terminal. */
async function promptReleaseMetadata(
  options: Pick<RunWorkflowCommandOptions, "releaseVersion" | "releaseNotes">,
  config: ReleaseConfig,
): Promise<{ releaseVersion?: string; releaseNotes?: string }> {
  const result = { releaseVersion: options.releaseVersion, releaseNotes: options.releaseNotes };
  if (!process.stdin.isTTY || !process.stdout.isTTY) return result;
  if (result.releaseVersion === undefined) {
    const answer = await p.text({
      message: "Release version",
      initialValue: (await sourceVersionDefault(config)) ?? "",
      placeholder: "1.0.0",
    });
    if (p.isCancel(answer)) throw new Error("Cancelled.");
    result.releaseVersion = answer;
  }
  if (result.releaseNotes === undefined) {
    const answer = await p.text({
      message: "Release notes (optional)",
      initialValue: config.description ?? "",
    });
    if (p.isCancel(answer)) throw new Error("Cancelled.");
    result.releaseNotes = answer;
  }
  return result;
}

async function selectWorkflow(context: PipelabContext, id: string) {
  const saved = isWorkflowFileArgument(id) ? undefined : await findEntry(context, id);
  if (isWorkflowFileArgument(id) || (!saved && id.endsWith(".json"))) {
    return { file: resolve(id), config: await loadWorkflowFile(id) };
  }
  return { config: await loadWorkflow(context, saved ?? (await loadEntry(context, id))) };
}

function prepare(flow: ReleaseConfig, options: RunWorkflowCommandOptions) {
  try {
    return prepareReleaseWorkflow(
      flow,
      options.releaseVersion?.trim() || "0.0.0",
      process.env,
      options.releaseNotes?.trim() ?? "",
      options.destination,
    );
  } catch (error) {
    if (error instanceof WorkflowPlanError)
      throw new CliError("INVALID_WORKFLOW", error.message, error.issues);
    throw error;
  }
}

function executionOptions(options: RunWorkflowCommandOptions): ExecuteWorkflowOptions {
  return {
    release: { version: options.releaseVersion, description: options.releaseNotes },
    connectionOverrides: parseWorkflowConnectionOverrides(options.connection ?? []),
    persist: !options.skipPersistence,
    skipPreflight: options.skipPreflight,
    destinations: options.destination,
    replay: options.replay,
  };
}

export async function viewWorkflowCommand(
  id: string,
  options: RunWorkflowCommandOptions,
  check: boolean,
) {
  const context = contextFor(options.userData);
  const { config, file } = await selectWorkflow(context, id);
  const prepared = prepare(config, options);
  if (check) {
    const checks = await checkWorkflowReadiness(context, config, executionOptions(options));
    const status = checks.some(({ result }) => result.status === "failed")
      ? "failed"
      : checks.some(({ result }) => result.status === "unverifiable")
        ? "unverifiable"
        : "ready";
    if (options.json) writeJson({ id: config.id, status, checks });
    else {
      console.log(`${statusLabel(status)}  ${ink(config.name || config.id, "bold")}`);
      if (checks.length) {
        printTable(
          ["STATUS", "DESTINATION", "DETAIL"],
          checks.map(({ destination, result }) => [
            statusLabel(result.status),
            destination,
            result.status === "failed"
              ? result.message
              : result.status === "unverifiable"
                ? result.reason
                : "—",
          ]),
        );
      } else {
        console.log(ink("No provider checks configured.", "dim"));
      }
    }
    if (status === "failed") process.exitCode = 1;
    return;
  }
  const summary = {
    id: config.id,
    file,
    name: config.name,
    projectId: config.project,
    source: config.source.provider,
    builds: config.builds.map(({ id, engine, targets }) => ({
      id,
      engine,
      targets: targets.map(({ id }) => id),
    })),
    destinations: (options.destination?.length ? prepared.config : config).destinations.map(
      ({ id, provider, enabled, slots }) => ({
        id,
        provider,
        enabled,
        slots: slots.map(({ id, enabled }) => ({ id, enabled })),
      }),
    ),
    requiredEnvironmentVariables: prepared.requiredEnvironmentVariables,
    connectionRequirements: prepared.connectionRequirements,
  };
  if (options.json) writeJson(summary);
  else {
    console.log(`${ink(config.name || config.id, "bold")}  ${ink(config.id, "dim")}`);
    console.log(ink(`Project ${config.project}${file ? `  ·  ${file}` : ""}`, "dim"));
    console.log();
    printTable(
      ["STAGE", "NAME", "DETAIL"],
      [
        ["Source", providerLabel(summary.source), summary.source],
        ...summary.builds.map((build) => ["Build", build.id, build.targets.join(", ")]),
        ...summary.destinations.map((destination) => [
          "Destination",
          destination.id,
          destination.enabled ? destination.provider : statusLabel("disabled"),
        ]),
      ],
    );
    if (summary.requiredEnvironmentVariables.length)
      console.log(`
${ink("Environment", "bold")}  ${summary.requiredEnvironmentVariables.join(", ")}`);
    if (summary.connectionRequirements.length)
      console.log(
        `${ink("Connections", "bold")}  ${summary.connectionRequirements.map(({ alias }) => alias).join(", ")}`,
      );
  }
}

export function printWorkflowSchema() {
  writeJson({ schemaVersion: 1, providers: buildCoreReleaseRegistry() });
}

export async function runWorkflowCommand(id: string, options: RunWorkflowCommandOptions) {
  const selected = await selectWorkflow(contextFor(options.userData), id);
  return runSelectedWorkflow(selected.config, { ...options, replay: { file: selected.file } }, id);
}

async function runSelectedWorkflow(
  flow: ReleaseConfig,
  options: RunWorkflowCommandOptions,
  label = flow.id,
) {
  if (options.detach && (options.dryRun || options.skipPersistence))
    throw new CliError("INVALID_ARGUMENTS", "--detach requires an actual, persisted run.");
  if (!options.dryRun && !options.json && options.prompt !== false && !options.detach) {
    options = { ...options, ...(await promptReleaseMetadata(options, flow)) };
  }
  const prepared = prepare(flow, options);
  const engineOptions = executionOptions(options);
  if (engineOptions.connectionOverrides?.some((override) => override.value.kind === "literal"))
    console.warn(
      "Warning: literal --connection values may appear in shell history and process listings. Use env:VARIABLE for secrets.",
    );
  if (options.dryRun) {
    const checks = listPreflightDestinations({
      ...prepared,
      providers: builtInProviders,
    });
    const output = {
      type: "workflow-dry-run",
      config: prepared.config,
      plan: prepared.plan,
      workflow: prepared.workflow,
    };
    if (options.output) await saveJsonFile(options.output, output);
    if (options.json) {
      // The public plan omits raw configuration values and compiled command inputs.
      writeJson({
        id: flow.id,
        status: "planned",
        version: options.releaseVersion?.trim() || "0.0.0",
        steps: prepared.workflow.steps.map(({ id, uses, needs, delivery }) => ({
          id,
          uses,
          needs,
          ...(delivery ? { destinationId: delivery.destinationId, slotId: delivery.slotId } : {}),
        })),
        checks,
        connectionRequirements: prepared.connectionRequirements,
        requiredEnvironmentVariables: prepared.requiredEnvironmentVariables,
      });
    } else {
      console.log(
        ink(
          `Dry run for ${label}: ${flow.builds.length} build profile(s), ${flow.destinations.length} destination(s)`,
          "bold",
        ),
      );
      if (process.stdout.isTTY && prepared.workflow.steps.length) {
        console.log();
        printTable(
          ["STEP", "ACTION"],
          prepared.workflow.steps.map(({ id, uses }) => [id, uses]),
        );
      }
      if (checks.length)
        console.log(
          `A real run checks these first (not checked in a dry run): ${checks.join(", ")}`,
        );
    }
    return;
  }
  if (options.detach) {
    const runId = await startWorkflowWorker({ config: flow, options });
    if (options.json) writeJson({ runId, status: "started" });
    else if (process.stdout.isTTY) console.log(`${statusLabel("running")}  ${ink(runId, "bold")}`);
    else console.log(runId);
    return;
  }
  if (options.json || options.replay?.previousRunId)
    return runWithoutRenderer(flow, options, engineOptions);
  return runWithRenderer(flow, prepared, options, engineOptions);
}

async function saveJsonFile(path: string, value: unknown) {
  const { writeFile } = await import("node:fs/promises");
  await writeFile(path, JSON.stringify(value, null, 2));
}

async function executeFromCli(
  flow: ReleaseConfig,
  options: RunWorkflowCommandOptions,
  engineOptions: ExecuteWorkflowOptions,
  onRunCreated: (id: string) => void | Promise<void>,
) {
  const controller = new AbortController();
  const interrupt = () => controller.abort("Interrupted by user");
  process.on("SIGINT", interrupt);
  process.on("SIGTERM", interrupt);
  try {
    return await executeWorkflow(contextFor(options.userData), `workflows/${flow.id}.json`, {
      ...engineOptions,
      ...(options.replay?.file || options.useProvidedConfig ? { workflowConfig: flow } : {}),
      signal: controller.signal,
      onRunCreated,
    });
  } finally {
    process.off("SIGINT", interrupt);
    process.off("SIGTERM", interrupt);
  }
}

async function runWithoutRenderer(
  flow: ReleaseConfig,
  options: RunWorkflowCommandOptions,
  engineOptions: ExecuteWorkflowOptions,
  acknowledge?: (id: string) => void,
) {
  let runId: string | undefined;
  try {
    const result = await executeFromCli(flow, options, engineOptions, (id) => {
      runId = id;
      if (acknowledge) acknowledge(id);
      else if (!options.json) console.error(`Run ID: ${id}`);
    });
    const output = { runId: result.runId, result: result.safeResult };
    if (options.output) await saveJsonFile(options.output, output);
    if (options.json && !acknowledge) writeJson(output);
    if (options.failOnError !== false && result.result.status === "completed-with-errors") {
      if (!options.json && !acknowledge) throw new Error("Workflow completed with errors");
      process.exitCode = 1;
    }
  } catch (error) {
    if (runId && !acknowledge) {
      throw new CliError("RUN_FAILED", error instanceof Error ? error.message : String(error), {
        runId,
      });
    }
    throw error;
  }
}

export function executeWorkflowWorker(
  { config, options }: WorkflowWorkerRequest,
  acknowledge: (id: string) => void,
) {
  return runWithoutRenderer(config, options, executionOptions(options), acknowledge);
}

export async function rerunWorkflow(
  run: BuildHistoryEntry,
  options: RunWorkflowCommandOptions & {
    failed?: boolean;
    step?: string;
    confirmDeliveries?: boolean;
  },
) {
  if (run.status === "running")
    throw new CliError("RUN_ACTIVE", "Wait for the run to finish before retrying it.");
  if (
    run.steps.some(
      (step) =>
        (step.uses === RELEASE_BEFORE_BUILD_TASK_ID || step.uses === RELEASE_HOOK_TASK_ID) &&
        (step.status === "failed" || step.phases?.some((phase) => phase.warnings.length > 0)),
    )
  ) {
    throw new CliError(
      "REPLAY_UNAVAILABLE",
      "This run had a failed hook. Fix the command and start a new workflow run.",
    );
  }
  const replay = run.metadata?.replay;
  if (
    !replay ||
    typeof replay !== "object" ||
    !("fingerprint" in replay) ||
    typeof replay.fingerprint !== "string" ||
    !run.workflowId
  )
    throw new CliError("REPLAY_UNAVAILABLE", "This run has no recorded workflow fingerprint.");
  if (
    !options.dryRun &&
    "needsConnections" in replay &&
    replay.needsConnections &&
    !options.connection?.length
  )
    throw new CliError(
      "CONNECTION_REQUIRED",
      "Supply the original run's connection overrides again.",
    );
  if (
    !options.dryRun &&
    "needsNotes" in replay &&
    replay.needsNotes &&
    options.releaseNotes === undefined
  )
    throw new CliError(
      "RELEASE_NOTES_REQUIRED",
      "Pass --release-notes to retry a run that used custom notes.",
    );
  const file = "file" in replay && typeof replay.file === "string" ? replay.file : undefined;
  const { config: savedConfig } = await selectWorkflow(
    contextFor(options.userData),
    file ?? run.workflowId,
  );
  if (workflowConfigFingerprint(savedConfig) !== replay.fingerprint)
    throw new CliError("WORKFLOW_CHANGED", "The workflow has changed since the recorded run.");
  // A run limited to some destinations is retried inside that scope, never against the whole workflow.
  const scope =
    "destinations" in replay && Array.isArray(replay.destinations)
      ? replay.destinations.filter((selector): selector is string => typeof selector === "string")
      : [];
  let config = savedConfig;
  if (scope.length) {
    try {
      config = scopeWorkflowDestinations(savedConfig, scope);
    } catch (error) {
      if (error instanceof WorkflowPlanError)
        throw new CliError("INVALID_WORKFLOW", error.message, error.issues);
      throw error;
    }
  }
  if (options.failed && options.step)
    throw new CliError("INVALID_ARGUMENTS", "Choose either --failed or --step.");
  if (options.failed || options.step) {
    const selected = prepare(config, {
      ...options,
      releaseVersion: run.version,
    }).workflow.steps.flatMap((step) => {
      const previous = run.steps.find(({ id }) => id === step.id);
      if (!step.delivery || !previous) return [];
      if (options.step) return step.id === options.step ? [step.delivery] : [];
      return ["failed", "skipped", "cancelled", "pending"].includes(previous.status)
        ? [step.delivery]
        : [];
    });
    if (!selected.length && options.step)
      throw new CliError("STEP_NOT_FOUND", "Choose a destination step from the original run.");
    if (!selected.length)
      throw new CliError(
        "NO_FAILED_DELIVERIES",
        "There are no failed or unreached destinations to retry.",
      );
    for (const destination of config.destinations) {
      for (const slot of destination.slots)
        slot.enabled &&= selected.some(
          ({ destinationId, slotId }) => destinationId === destination.id && slotId === slot.id,
        );
      destination.enabled &&= destination.slots.some(({ enabled }) => enabled);
    }
  }
  if (!options.dryRun && !options.confirmDeliveries)
    throw new CliError(
      "CONFIRMATION_REQUIRED",
      "Retrying a run may publish releases. Use --dry-run to preview or --confirm-deliveries to proceed.",
    );
  return runSelectedWorkflow(config, {
    ...options,
    releaseVersion: options.releaseVersion ?? run.version,
    prompt: false,
    useProvidedConfig: true,
    replay: {
      file,
      previousRunId: run.id,
      fingerprint: replay.fingerprint,
      ...(scope.length ? { destinations: scope } : {}),
    },
  });
}

async function runWithRenderer(
  flow: ReleaseConfig,
  prepared: ReturnType<typeof prepareReleaseWorkflow>,
  options: RunWorkflowCommandOptions,
  engineOptions: ExecuteWorkflowOptions,
) {
  // The same workflow the engine runs: led by its preflight step unless skipped.
  const workflow = workflowForRun(prepared, builtInProviders, engineOptions);
  const completion = new Map<string, RunCompletion>();
  const waiters = new Map<string, Promise<void>>();
  const phaseCompletion = new Map<string, () => void>();
  const phaseWaiters = new Map<string, Promise<void>>();
  const phaseControls = new Map<string, WorkflowListrTask>();
  const phaseTaskLogs = new Map<string, string[]>();
  const taskOutputBuffers = new Map<string, ReturnType<typeof createWorkflowTaskOutputBuffer>>();
  const activePhaseByStep = new Map<string, string>();
  const phaseStates = new Map<string, ListrTaskState>();
  const phaseTitles = new Map<string, string>();
  const phaseWarnings = new Map<string, string[]>();
  const phaseSettled = new Set<string>();
  const settledSteps = new Set<string>();
  const taskControls = new Map<string, WorkflowListrTask>();
  const taskStates = new Map<string, ListrTaskState>();
  const taskLogs = new Map<string, string[]>();
  const taskStartedAt = new Map<string, number>();
  const taskElapsed = new Map<string, number>();
  const taskProgress = new Map<string, string>();
  const taskTimers = new Map<string, ReturnType<typeof setInterval>>();
  const workflowTitle = flow.name || "Workflow";
  let workflowTaskControl: WorkflowListrTask | undefined;
  let preparationControl: WorkflowListrTask | undefined;
  let preparationTitle = "Preparing runtime";
  let runtimeStarted = false;
  const preparationReady = Promise.withResolvers<void>();
  const workflowStartedAt = performance.now();
  const updateWorkflowTitle = (durationMs = performance.now() - workflowStartedAt) => {
    if (workflowTaskControl) {
      workflowTaskControl.task.title = `${workflowTitle} · ${formatWorkflowStepElapsed(durationMs)}`;
    }
  };
  const workflowTimer = process.stdout.isTTY
    ? setInterval(() => updateWorkflowTitle(), 100)
    : undefined;
  const workflowLogs: Array<WorkflowLogs> = [];
  const phaseKey = (stepId: string, phaseId: string) => `${stepId}\0${phaseId}`;
  const updateTask = (stepId: string, state: ListrTaskState) => {
    taskStates.set(stepId, state);
    const task = taskControls.get(stepId);
    if (task) task.task.state$ = state;
  };
  const updateTaskTitle = (stepId: string, durationMs: number) => {
    taskElapsed.set(stepId, durationMs);
    const task = taskControls.get(stepId);
    const title = stepTitleById.get(stepId);
    // Let Listr2's renderer cadence redraw the latest title without forcing a render per timer tick.
    if (task && title) {
      const progress = taskProgress.get(stepId);
      task.task.title = `${title} · ${formatWorkflowStepElapsed(durationMs)}${progress ? ` · ${progress}` : ""}`;
    }
  };
  const clearTaskTimer = (stepId: string) => {
    const timer = taskTimers.get(stepId);
    if (timer) clearInterval(timer);
    taskTimers.delete(stepId);
  };
  const startTaskTimer = (stepId: string) => {
    clearTaskTimer(stepId);
    const startedAt = performance.now();
    taskStartedAt.set(stepId, startedAt);
    updateTaskTitle(stepId, 0);
    if (process.stdout.isTTY) {
      taskTimers.set(
        stepId,
        setInterval(() => updateTaskTitle(stepId, performance.now() - startedAt), 100),
      );
    }
  };
  const finishTaskTimer = (stepId: string, durationMs?: number) => {
    clearTaskTimer(stepId);
    taskProgress.delete(stepId);
    const startedAt = taskStartedAt.get(stepId);
    const elapsed =
      durationMs ??
      (startedAt === undefined ? taskElapsed.get(stepId) : performance.now() - startedAt);
    taskStartedAt.delete(stepId);
    if (elapsed !== undefined) updateTaskTitle(stepId, elapsed);
    return elapsed;
  };
  const clearTaskOutput = (stepId: string) => {
    if (!activePhaseByStep.has(stepId)) updateTaskOutput(stepId, "", true);
    taskLogs.delete(stepId);
    taskOutputBuffers.delete(stepId);
    const task = taskControls.get(stepId);
    if (task) task.task.outputReset$ = null;
  };
  const clearPhaseOutput = (stepId: string, phaseId: string) => {
    const key = phaseKey(stepId, phaseId);
    if (activePhaseByStep.get(stepId) === phaseId) updateTaskOutput(stepId, "", true);
    phaseTaskLogs.delete(key);
    taskOutputBuffers.delete(key);
    if (activePhaseByStep.get(stepId) === phaseId) activePhaseByStep.delete(stepId);
  };
  const clearActivePhaseOutput = (stepId: string) => {
    const phaseId = activePhaseByStep.get(stepId);
    if (phaseId) clearPhaseOutput(stepId, phaseId);
  };
  const updatePhaseTaskTitle = (stepId: string, phaseId: string) => {
    const key = phaseKey(stepId, phaseId);
    const task = phaseControls.get(key);
    if (!task) return;
    const title = phaseTitles.get(key);
    if (!title) return;
    const line = phaseTaskLogs.get(key)?.at(-1);
    task.title =
      line && activePhaseByStep.get(stepId) === phaseId
        ? `${title}\n› ${workflowPhaseOutputLine(line)}`
        : title;
  };
  const updateTaskOutput = (stepId: string, output: string, flush = false, chunk = false) => {
    const activePhaseId = activePhaseByStep.get(stepId);
    const outputKey = activePhaseId ? phaseKey(stepId, activePhaseId) : stepId;
    let outputBuffer = taskOutputBuffers.get(outputKey);
    if (!outputBuffer) {
      outputBuffer = createWorkflowTaskOutputBuffer();
      taskOutputBuffers.set(outputKey, outputBuffer);
    }
    const outputLines = [
      ...(chunk
        ? outputBuffer.push(output)
        : [...outputBuffer.flush(), ...outputBuffer.pushMessage(output)]),
      ...(flush ? outputBuffer.flush() : []),
    ]
      .map(cleanseAnsi)
      .filter((line) => line.trim().length > 0);
    if (activePhaseId) {
      const key = phaseKey(stepId, activePhaseId);
      const lines = [...(phaseTaskLogs.get(key) || []), ...outputLines].slice(
        -workflowTaskOutputLineLimit,
      );
      phaseTaskLogs.set(key, lines);
      updatePhaseTaskTitle(stepId, activePhaseId);
      return;
    }
    const lines = [...(taskLogs.get(stepId) || []), ...outputLines].slice(
      -workflowTaskOutputLineLimit,
    );
    taskLogs.set(stepId, lines);
    const task = taskControls.get(stepId);
    if (task) for (const line of outputLines) task.output = workflowPhaseOutputLine(line);
  };
  const updatePhase = (stepId: string, phaseId: string, state: ListrTaskState, title: string) => {
    const key = phaseKey(stepId, phaseId);
    phaseStates.set(key, state);
    phaseTitles.set(key, title);
    const task = phaseControls.get(key);
    if (task) {
      if (state === ListrTaskState.SKIPPED) {
        task.title =
          workflow.steps
            .find((step) => step.id === stepId)
            ?.phases?.find((phase) => phase.id === phaseId)?.title || title;
        task.skip(title);
      } else {
        task.title = title;
        task.task.state$ = state;
      }
    }
  };
  const waitForPhase = (stepId: string, phaseId: string) => {
    const key = phaseKey(stepId, phaseId);
    const existing = phaseWaiters.get(key);
    if (existing) return existing;
    const promise = new Promise<void>((resolve) => phaseCompletion.set(key, resolve));
    phaseWaiters.set(key, promise);
    if (phaseSettled.has(key)) phaseCompletion.get(key)?.();
    return promise;
  };
  const printWorkflowLogs = () => {
    if (!options.verbose || workflowLogs.length === 0) return;
    console.log(`\n${ink("Workflow logs", "bold")}`);
    for (const { stepTitle, message } of workflowLogs) {
      for (const line of workflowTaskOutputLines(message)) console.log(`[${stepTitle}] ${line}`);
    }
  };
  const waitFor = (stepId: string) => {
    const existing = waiters.get(stepId);
    if (existing) return existing;
    const promise = new Promise<void>((resolve, reject) =>
      completion.set(stepId, { resolve, reject }),
    );
    void promise.catch(() => undefined);
    waiters.set(stepId, promise);
    return promise;
  };
  const stepTasks = workflow.steps.map((step) => ({
    id: step.id,
    step,
    title: workflowStepTitle(step),
  }));
  const stepTitleById = new Map<string, string>(
    stepTasks.map((step) => [step.id, step.title] as const),
  );
  const stepTask = (step: WorkflowStepTask) => {
    stepTitleById.set(step.id, step.title);
    return {
      title: step.title,
      rendererOptions: { outputBar: workflowTaskOutputLineLimit },
      task: (_ctx: unknown, task: WorkflowListrTask) => {
        taskControls.set(step.id, task);
        task.task.state$ = taskStates.get(step.id) || ListrTaskState.WAITING;
        const startedAt = taskStartedAt.get(step.id);
        const elapsed = taskElapsed.get(step.id);
        if (startedAt !== undefined) updateTaskTitle(step.id, performance.now() - startedAt);
        else if (elapsed !== undefined) updateTaskTitle(step.id, elapsed);
        const lines = activePhaseByStep.has(step.id) ? undefined : taskLogs.get(step.id);
        if (lines?.length) for (const line of lines) task.output = line;
        if (!step.step.phases?.length) return waitFor(step.id);
        const nested = task.newListr(
          [
            ...step.step.phases.map((phase) => ({
              title: phase.title,
              skip: () => {
                const key = phaseKey(step.id, phase.id);
                return phaseStates.get(key) === ListrTaskState.SKIPPED
                  ? phaseTitles.get(key) || "Skipped"
                  : false;
              },
              task: (_phaseContext: unknown, phaseTask: WorkflowListrTask) => {
                const key = phaseKey(step.id, phase.id);
                phaseControls.set(key, phaseTask);
                phaseTask.title = phaseTitles.get(key) || phase.title;
                if (phaseTaskLogs.get(key)?.length) updatePhaseTaskTitle(step.id, phase.id);
                phaseTask.task.state$ = phaseStates.get(key) || ListrTaskState.WAITING;
                return waitForPhase(step.id, phase.id);
              },
            })),
            { task: () => waitFor(step.id) },
          ],
          {
            concurrent: true,
            exitOnError: false,
            rendererOptions: {
              collapseSubtasks: false,
              collapseSkips: false,
              outputBar: workflowTaskOutputLineLimit,
              showErrorMessage: true,
              showSkipMessage: true,
            },
          },
        );
        return nested;
      },
    };
  };
  const taskGroups = createWorkflowTaskGroups(
    stepTasks,
    prepared.config,
    prepared.plan,
    prepared.registry,
    stepTask,
  );
  for (const task of stepTasks) waitFor(task.id);
  const originalConsoleDebug = console.debug;
  if (!options.verbose) console.debug = () => undefined;
  const execution = executeFromCli(
    flow,
    options,
    {
      ...engineOptions,
      logger: {
        info: (...args) => {
          if (runtimeStarted) return;
          preparationTitle = `Preparing runtime · ${args.join(" ")}`;
          if (preparationControl) preparationControl.title = preparationTitle;
        },
        warn: (...args) => console.warn(...args),
        error: (...args) => console.error(...args),
      },
      onEvent: (event: WorkflowEvent) => {
        if (!runtimeStarted) {
          runtimeStarted = true;
          preparationReady.resolve();
        }
        if (event.type === "step.started") {
          startTaskTimer(event.stepId);
          updateTask(event.stepId, ListrTaskState.STARTED);
        } else if (event.type === "step.progress") {
          taskProgress.set(event.stepId, formatWorkflowStepProgress(event));
        } else if (event.type === "step.log") {
          if (options.verbose) {
            workflowLogs.push({
              stepTitle: stepTitleById.get(event.stepId) || event.stepId,
              message: event.message,
            });
          }
          if (process.stdout.isTTY)
            updateTaskOutput(event.stepId, event.message, false, event.chunk === true);
          updateTask(event.stepId, taskStates.get(event.stepId) || ListrTaskState.STARTED);
        } else if (event.type === "step.completed") {
          settledSteps.add(event.stepId);
          finishTaskTimer(event.stepId, event.duration);
          clearActivePhaseOutput(event.stepId);
          clearTaskOutput(event.stepId);
          updateTask(event.stepId, ListrTaskState.COMPLETED);
          completion.get(event.stepId)?.resolve();
        } else if (event.type === "step.failed") {
          settledSteps.add(event.stepId);
          finishTaskTimer(event.stepId, event.duration);
          clearActivePhaseOutput(event.stepId);
          clearTaskOutput(event.stepId);
          updateTask(event.stepId, ListrTaskState.FAILED);
          const task = taskControls.get(event.stepId);
          if (task) {
            task.task.message$ = {
              error: workflowTaskOutputLines(event.error.message)[0] || "Workflow step failed",
            };
          }
          completion.get(event.stepId)?.reject(new Error(event.error.message));
        } else if (event.type === "step.skipped") {
          settledSteps.add(event.stepId);
          finishTaskTimer(event.stepId);
          clearActivePhaseOutput(event.stepId);
          updateTaskOutput(
            event.stepId,
            `Skipped (blocked by ${event.blockedBy.join(", ")})`,
            true,
          );
          updateTask(event.stepId, ListrTaskState.SKIPPED);
          completion.get(event.stepId)?.resolve();
        } else if (
          event.type === "phase.started" ||
          event.type === "phase.completed" ||
          event.type === "phase.skipped" ||
          event.type === "phase.failed" ||
          event.type === "phase.warning" ||
          event.type === "phase.not-reached" ||
          event.type === "phase.not-reported"
        ) {
          const phase = workflow.steps
            .find((candidate) => candidate.id === event.stepId)
            ?.phases?.find((candidate) => candidate.id === event.phaseId);
          const title = phase?.title || event.phaseId;
          const elapsed =
            "duration" in event ? ` · ${formatWorkflowStepElapsed(event.duration)}` : "";
          const settlePhase = (state: ListrTaskState, detail: string) => {
            const key = phaseKey(event.stepId, event.phaseId);
            phaseSettled.add(key);
            const warnings = phaseWarnings.get(key) || [];
            const warningDetail = warnings.length ? ` · Warning: ${warnings.join("; ")}` : "";
            updatePhase(
              event.stepId,
              event.phaseId,
              state,
              `${title} · ${detail}${warningDetail}${elapsed}`,
            );
            clearPhaseOutput(event.stepId, event.phaseId);
            phaseCompletion.get(key)?.();
          };
          switch (event.type) {
            case "phase.started":
              clearTaskOutput(event.stepId);
              activePhaseByStep.set(event.stepId, event.phaseId);
              const key = phaseKey(event.stepId, event.phaseId);
              phaseTaskLogs.delete(key);
              taskOutputBuffers.delete(key);
              updatePhase(
                event.stepId,
                event.phaseId,
                ListrTaskState.STARTED,
                `${title} · Running`,
              );
              break;
            case "phase.completed":
              settlePhase(ListrTaskState.COMPLETED, event.message || "Completed");
              break;
            case "phase.skipped":
              settlePhase(ListrTaskState.SKIPPED, `Skipped: ${event.reason}`);
              break;
            case "phase.failed": {
              settlePhase(ListrTaskState.FAILED, `Failed: ${event.error.message}`);
              const control = phaseControls.get(phaseKey(event.stepId, event.phaseId));
              if (control) control.task.message$ = { error: event.error.message };
              break;
            }
            case "phase.warning": {
              const key = phaseKey(event.stepId, event.phaseId);
              const warnings = phaseWarnings.get(key) || [];
              warnings.push(event.message);
              phaseWarnings.set(key, warnings);
              updatePhase(
                event.stepId,
                event.phaseId,
                phaseStates.get(key) || ListrTaskState.STARTED,
                `${title} · Warning: ${warnings.join("; ")}`,
              );
              updatePhaseTaskTitle(event.stepId, event.phaseId);
              break;
            }
            case "phase.not-reached":
              settlePhase(ListrTaskState.SKIPPED, "Not reached");
              break;
            case "phase.not-reported":
              settlePhase(ListrTaskState.SKIPPED, "Not reported");
              break;
          }
        }
      },
    },
    (id) => {
      if (!options.skipPersistence) console.error(`Run ID: ${id}`);
    },
  );
  void execution
    .finally(() => {
      if (workflowTimer) clearInterval(workflowTimer);
      updateWorkflowTitle();
      console.debug = originalConsoleDebug;
    })
    .catch(() => undefined);
  const preparation = Promise.race([preparationReady.promise, execution.then(() => undefined)]);
  void preparation.catch(() => undefined);
  const listr = createWorkflowListr(
    workflowTitle,
    taskGroups,
    execution,
    (task) => {
      workflowTaskControl = task;
      updateWorkflowTitle();
    },
    (error) => {
      if (workflowTaskControl) {
        const message = error instanceof Error ? error.message : String(error);
        workflowTaskControl.task.message$ = {
          error: workflowTaskOutputLines(message)[0] || "Workflow failed",
        };
        workflowTaskControl.task.state$ = ListrTaskState.FAILED;
      }
      for (const step of stepTasks) {
        if (settledSteps.has(step.id)) continue;
        finishTaskTimer(step.id);
        updateTaskOutput(step.id, "Not started because workflow execution failed");
        updateTask(step.id, ListrTaskState.SKIPPED);
        for (const phase of step.step.phases || []) {
          const key = phaseKey(step.id, phase.id);
          if (phaseSettled.has(key)) continue;
          phaseSettled.add(key);
          updatePhase(step.id, phase.id, ListrTaskState.SKIPPED, `${phase.title} · Not reached`);
          phaseCompletion.get(key)?.();
        }
        settledSteps.add(step.id);
        completion.get(step.id)?.resolve();
      }
    },
    {
      title: "Preparing runtime",
      task: async (_context: unknown, task: WorkflowListrTask) => {
        preparationControl = task;
        task.title = preparationTitle;
        await preparation;
        task.title = "Runtime ready";
      },
    },
  );
  const listRun = listr.run();
  const result = await execution.catch(async (error: unknown) => {
    await listRun.catch(() => undefined);
    printWorkflowLogs();
    throw error;
  });
  await listRun;
  printWorkflowLogs();
  const shareLinks = shareLinksOf(result.result.artifacts);
  if (shareLinks.length) {
    console.log(`\n${ink("Share links", "bold")}`);
    for (const { artifact, url } of shareLinks) console.log(`${artifact}  ${url}`);
  }
  if (options.output) {
    const { writeFile } = await import("node:fs/promises");
    await writeFile(
      options.output,
      JSON.stringify({ result: result.safeResult, runId: result.runId }, null, 2),
    );
  }
  // Failing deployments exit nonzero unless the caller explicitly opts out.
  if (options.failOnError !== false && result.result.status === "completed-with-errors") {
    throw new Error("Workflow completed with errors");
  }
}
