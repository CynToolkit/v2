import { createHash } from "node:crypto";
import {
  createLocalHost,
  createRunScopedWorkflowValueResolver,
  runWorkflow,
  type WorkflowConnectionOverride,
  type WorkflowConnectionValues,
  type Workflow,
  type WorkflowEnvironment,
  type WorkflowEvent,
  type Logger as WorkflowLogger,
  type WorkflowResult,
} from "@pipelab/workflow-runtime";
import { customAlphabet, nanoid } from "nanoid";
import { mkdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  buildReleaseCatalog,
  compileReleasePlan,
  resolveReleaseDefaults,
  validateRelease,
  type BuildHistoryEntry,
  type ExecutionStep,
  type LogEntry,
  type PreflightResult,
  type ReleaseSourceTestInput,
  type ReleaseConfig,
  type ValidationIssue,
  type ReleaseNotificationEvent,
  parseReleaseConfig,
  PREFLIGHT_TASK_ID,
  useLogger,
} from "@pipelab/shared";
import { CacheFolder, PipelabContext } from "../context";
import { ReleasePersistence } from "../release-persistence";
import { ensureNodeJS, ensurePNPM } from "../utils/remote";
import { createPipelabWorkflowTasks } from "../workflow-tasks";
import { workflowTaskFactories } from "../workflow-tasks/registry";
import { createWorkflowTaskRegistry, type ProviderServices } from "../workflow-tasks";
import { useAPI } from "../ipc-core";
import { BuildHistoryStorage } from "./build-history";
import { monitorWorkflowCancellation } from "./workflow-run-control";
import { WorkflowRunCancellationRegistry } from "./workflow-run-cancellation";
import { getPipelabCloudDownloadUrl } from "../pipelab-cloud";
import { buildCoreReleaseRegistry } from "../release/registry";
import { getReleaseWorkflowValueRequirements } from "../release/workflow-value-requirements";
import {
  noDestinationIssue,
  planReleaseForEditor,
  planReleaseForHost,
  releaseConfigForHost,
} from "../release/plan-for-host";
import { builtInProviders } from "../providers-registry";
import { contextOnlyServices, testConnection } from "./connection-test";
import { ConnectionTestPrompts } from "./connection-test-prompts";
import { discoverConnection } from "./connection-discovery";
import { selectReleaseHookArtifacts } from "../release/hook-artifacts";
import { measureArtifacts } from "../release/measure-artifacts";
import { applyRetention } from "../release/apply-retention";
import { dispatchRunNotifications } from "../release/notifications";
import {
  preflightSkipped,
  runPreflights,
  workflowForRun,
  type PreflightOutcome,
  type PreflightScope,
} from "../release/preflight";
import { readConnectionTestStates, recordConnectionTest } from "./connection-test-state";
import { createPreflightTask } from "../workflow-tasks/preflight";
import { scopeReleaseConfigToDestinations } from "../release/destination-selection";
import type { DestinationSelector } from "../release/destination-selection.types";
import type { ExecuteWorkflowOptionsRelease } from "./workflow.types";

// Run IDs are positional CLI arguments, so they cannot start with a hyphen.
const newRunId = customAlphabet(
  "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ_abcdefghijklmnopqrstuvwxyz",
  21,
);

const host = () => ({ platform: process.platform, architecture: process.arch });
const registry = () => buildCoreReleaseRegistry();
const catalog = () => buildReleaseCatalog(registry(), host());

const issuesFor = (config: ReleaseConfig) => {
  const resolved = releaseConfigForHost(config, registry(), host());
  const issues = validateRelease(resolved, registry(), { host: host() });
  return resolved.destinations.some((destination) => destination.enabled)
    ? issues
    : [...issues, noDestinationIssue];
};

export class WorkflowPlanError extends Error {
  constructor(readonly issues: ValidationIssue[]) {
    super(
      issues
        .filter((issue) => issue.severity === "error")
        .map((issue) => issue.message)
        .join("\n"),
    );
  }
}

/**
 * Narrows a workflow to the destinations chosen for one run. Every host reaches this through the
 * engine, so the CLI's `--destination` and the editor's "Ship to ..." menu plan identically.
 */
export const scopeWorkflowDestinations = (
  config: ReleaseConfig,
  selectors: readonly DestinationSelector[],
): ReleaseConfig => {
  const { config: scoped, issues } = scopeReleaseConfigToDestinations(
    config,
    selectors,
    registry(),
    host(),
  );
  if (issues.length) throw new WorkflowPlanError(issues);
  return scoped;
};

export const prepareReleaseWorkflow = (
  fullConfig: ReleaseConfig,
  version = "0.0.0",
  env: WorkflowEnvironment = process.env,
  releaseNotes = "",
  destinations?: readonly DestinationSelector[],
) => {
  const config = destinations?.length
    ? scopeWorkflowDestinations(fullConfig, destinations)
    : fullConfig;
  const releaseRegistry = registry();
  const context = {
    host: host(),
    variables: { version, releaseNotes },
    getEnvironmentVariableStatus: (name: string) => ({
      configured: Object.hasOwn(env, name),
      nonEmpty: Boolean(env[name]?.trim()),
    }),
  };
  const { config: resolvedConfig, plan } = planReleaseForHost(config, releaseRegistry, context);
  const errors = plan.issues.filter((issue) => issue.severity === "error");
  if (errors.length) throw new WorkflowPlanError(plan.issues);
  const valueRequirements = getReleaseWorkflowValueRequirements(
    resolvedConfig,
    plan,
    releaseRegistry,
    builtInProviders,
  );
  return {
    config: resolvedConfig,
    plan,
    registry: releaseRegistry,
    workflow: compileReleasePlan(resolvedConfig, plan, releaseRegistry, context),
    ...valueRequirements,
  };
};

const executionPlan = (workflow: Workflow) =>
  workflow.steps.map((step) => ({
    id: step.id,
    name: step.id,
    uses: step.uses,
    status: "pending" as const,
    startTime: 0,
    logs: new Array<LogEntry>(),
    ...(step.phases
      ? {
          phases: step.phases.map((phase) => ({
            ...phase,
            status: "pending" as const,
            warnings: new Array<string>(),
          })),
        }
      : {}),
    ...(step.delivery
      ? { destinationId: step.delivery.destinationId, slotId: step.delivery.slotId }
      : {}),
  }));

/** The code a history entry gives a step error; a failed preflight has its own. */
const stepErrorCode = (errorName: string) =>
  errorName === "PreflightFailedError" ? "PREFLIGHT_FAILED" : errorName;

export const applyWorkflowEventToHistory = (
  steps: ExecutionStep[],
  logs: LogEntry[],
  event: WorkflowEvent,
) => {
  const step =
    "stepId" in event ? steps.find((candidate) => candidate.id === event.stepId) : undefined;
  if (!step) return;

  if (
    event.type === "phase.started" ||
    event.type === "phase.completed" ||
    event.type === "phase.skipped" ||
    event.type === "phase.failed" ||
    event.type === "phase.warning" ||
    event.type === "phase.not-reached" ||
    event.type === "phase.not-reported"
  ) {
    if (event.type === "phase.warning" && event.diagnostic) {
      step.diagnostics ??= [];
      step.diagnostics.push(event.message);
    }
    const phase = step.phases?.find((candidate) => candidate.id === event.phaseId);
    if (!phase) return;
    switch (event.type) {
      case "phase.started":
        phase.status = "running";
        phase.startedAt = event.timestamp;
        return;
      case "phase.completed":
        phase.status = "completed";
        phase.completedAt = event.timestamp;
        phase.duration = event.duration;
        if (event.message !== undefined) phase.message = event.message;
        return;
      case "phase.skipped":
        phase.status = "skipped";
        phase.completedAt = event.timestamp;
        phase.duration = event.duration;
        phase.message = event.reason;
        return;
      case "phase.failed":
        phase.status = "failed";
        phase.completedAt = event.timestamp;
        phase.duration = event.duration;
        phase.error = event.error;
        return;
      case "phase.warning":
        phase.warnings.push(event.message);
        return;
      case "phase.not-reached":
        phase.status = "not-reached";
        phase.title = event.title;
        phase.completedAt = event.timestamp;
        return;
      case "phase.not-reported":
        phase.status = "not-reported";
        phase.title = event.title;
        phase.completedAt = event.timestamp;
        return;
    }
  }

  switch (event.type) {
    case "step.started":
      step.status = "running";
      step.startTime = event.timestamp;
      return;
    case "step.progress": {
      const { message, percent } = event;
      // A report with neither field clears the progress.
      if (message === undefined && percent === undefined) delete step.progress;
      else
        step.progress = {
          ...(message !== undefined ? { message } : {}),
          ...(percent !== undefined ? { percent } : {}),
        };
      return;
    }
    case "step.log": {
      const log: LogEntry = {
        id: nanoid(),
        timestamp: event.timestamp,
        level: event.stream === "stderr" ? "error" : "info",
        message: event.message,
        source: event.stepId,
      };
      step.logs.push(log);
      logs.push(log);
      return;
    }
    case "step.completed":
      delete step.progress;
      step.status = "completed";
      step.endTime = event.timestamp;
      step.duration = event.duration;
      step.output = event.outputs;
      return;
    case "step.failed":
      delete step.progress;
      step.status = "failed";
      step.endTime = event.timestamp;
      step.duration = event.duration;
      step.error = {
        message: event.error.message,
        code: stepErrorCode(event.error.name),
        timestamp: event.timestamp,
      };
      return;
    case "step.skipped":
      delete step.progress;
      step.status = "skipped";
      step.blockedBy = [...event.blockedBy];
      step.endTime = event.timestamp;
      step.duration = 0;
      return;
  }
};

const historyArtifacts = (
  result: Pick<WorkflowResult, "artifacts">,
): NonNullable<BuildHistoryEntry["artifacts"]> =>
  result.artifacts.map((artifact) => {
    return {
      id: artifact.id,
      path: artifact.path,
      ...(typeof artifact.size === "number" && artifact.size > 0 ? { size: artifact.size } : {}),
      descriptor: artifact.descriptor,
      version: artifact.version,
      stepId: artifact.stepId,
      artifact: artifact.artifact,
      checksum: artifact.checksum,
      cloud: artifact.cloud,
    };
  });

export function workflowConfigFingerprint(config: ReleaseConfig) {
  const serialized = JSON.stringify(config, (_key, value: unknown) =>
    value && typeof value === "object" && !Array.isArray(value)
      ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => a.localeCompare(b, "en")))
      : value,
  );
  return createHash("sha256").update(serialized).digest("hex");
}

export interface WorkflowReplayInput {
  file?: string;
  previousRunId?: string;
  fingerprint?: string;
  /** The destinations the original run was limited to, so a retry stays inside that scope. */
  destinations?: readonly DestinationSelector[];
}

export interface ExecuteWorkflowOptions {
  release?: ExecuteWorkflowOptionsRelease;
  workflowConfig?: ReleaseConfig;
  /**
   * Ship only to these destinations (`id`, or `id:slot`). The saved workflow is not changed, and
   * only the builds those destinations consume are planned.
   */
  destinations?: readonly DestinationSelector[];
  replay?: WorkflowReplayInput;
  env?: WorkflowEnvironment;
  connectionValues?: WorkflowConnectionValues;
  connectionOverrides?: readonly WorkflowConnectionOverride[];
  persist?: boolean;
  signal?: AbortSignal;
  onEvent?: (event: WorkflowEvent) => void;
  onRunCreated?: (id: string) => void | Promise<void>;
  logger?: WorkflowLogger;
  /** Skip the destination preflight gate (offline use). The skip is recorded in the run. */
  skipPreflight?: boolean;
}

export function prepareWorkflowExecution(stored: ReleaseConfig, options: ExecuteWorkflowOptions) {
  const version = options.release?.version?.trim() || "0.0.0";
  const runEnvironment = Object.freeze({ ...(options.env ?? process.env) });
  const releaseNotes = options.release?.description?.trim() || "";
  const prepared = prepareReleaseWorkflow(
    stored,
    version,
    runEnvironment,
    releaseNotes,
    options.destinations,
  );
  const { workflow, connectionRequirements, requiredEnvironmentVariables } = prepared;
  const connectionValues: Record<string, Record<string, string>> = {};
  for (const [alias, values] of Object.entries(options.connectionValues ?? {}))
    connectionValues[alias] = values;
  const valueResolver = createRunScopedWorkflowValueResolver(
    workflow,
    { version },
    runEnvironment,
    {
      connectionValues,
      connectionOverrides: options.connectionOverrides,
      connectionRequirements,
      requiredEnvironmentVariables,
    },
  );
  return { version, runEnvironment, releaseNotes, prepared, valueResolver };
}

export async function checkWorkflowReadiness(
  context: PipelabContext,
  config: ReleaseConfig,
  options: ExecuteWorkflowOptions = {},
) {
  const { version, prepared, valueResolver } = prepareWorkflowExecution(config, options);
  const services: ProviderServices = {
    context,
    executables: { node: context.getNodePath(), pnpm: context.getPnpmBinPath() },
    run: {
      id: config.id,
      workflowId: config.id,
      projectId: config.project,
      releaseVersion: version,
    },
    workflowCachePath: context.getCachePath(CacheFolder.Projects, config.project),
  };
  return valueResolver.redactObject(
    await runPreflights({
      ...prepared,
      providers: builtInProviders,
      services,
      valueResolver,
      signal: options.signal,
    }),
  );
}

export async function executeWorkflow(
  context: PipelabContext,
  configName: string,
  options: ExecuteWorkflowOptions = {},
) {
  if (options.persist === false) return executeWorkflowInternal(context, configName, options);
  const controller = new AbortController();
  const signal = options.signal
    ? AbortSignal.any([options.signal, controller.signal])
    : controller.signal;
  let stopMonitoring: (() => Promise<void>) | undefined;
  try {
    return await executeWorkflowInternal(
      context,
      configName,
      { ...options, signal },
      async (id) => {
        stopMonitoring = await monitorWorkflowCancellation(context, id, controller);
      },
    );
  } finally {
    await stopMonitoring?.();
  }
}

const executeWorkflowInternal = async (
  context: PipelabContext,
  configName: string,
  options: ExecuteWorkflowOptions,
  markActive?: (id: string) => Promise<void>,
) => {
  const workflowId = configName.replace(/^workflows\//, "").replace(/\.json$/, "");
  let storedEntity: Awaited<ReturnType<ReleasePersistence["loadWithProject"]>> | undefined;
  let stored: ReleaseConfig;
  if (options.workflowConfig) {
    stored = parseReleaseConfig(options.workflowConfig);
  } else {
    storedEntity = await new ReleasePersistence(context).loadWithProject(workflowId);
    stored = storedEntity.config;
  }
  if (stored.id !== workflowId)
    throw new Error(
      `Workflow config ID '${stored.id}' does not match execution ID '${workflowId}'.`,
    );
  const { version, runEnvironment, releaseNotes, prepared, valueResolver } =
    prepareWorkflowExecution(stored, options);
  const { config, connectionRequirements, requiredEnvironmentVariables } = prepared;
  const skipPreflight = preflightSkipped(config, options);
  const preflightScope: PreflightScope = {
    workflow: prepared.workflow,
    config,
    providers: builtInProviders,
    registry: prepared.registry,
    connectionRequirements,
  };
  // The preflight is the run's first step, so every check shows in the run and nothing else starts
  // before it passes.
  const workflow = workflowForRun(prepared, builtInProviders, options);
  const hasEnabledBeforeBuildHooks = config.builds.some((build) =>
    build.beforeBuild?.some((hook) => hook.enabled),
  );
  const { logger } = useLogger();
  const buildId = newRunId();
  const history = new BuildHistoryStorage(context);
  const persistHistory = options.persist !== false;
  const startTime = Date.now();
  const projectId = config.project;
  const liveSteps: ExecutionStep[] = executionPlan(workflow);
  const liveLogs: LogEntry[] = [];
  // Kept so a failed run still lists what its completed steps produced.
  const liveArtifacts: WorkflowResult["artifacts"] = [];
  const scope = options.destinations?.length ? options.destinations : options.replay?.destinations;
  const replay = {
    ...options.replay,
    ...(scope?.length ? { destinations: [...scope] } : {}),
    // Always the saved workflow, never the narrowed plan, so a retry can still match it.
    fingerprint: options.replay?.fingerprint ?? workflowConfigFingerprint(stored),
    needsConnections: Boolean(
      options.connectionOverrides?.length || Object.keys(options.connectionValues ?? {}).length,
    ),
    needsNotes: Boolean(releaseNotes),
  };
  if (persistHistory) {
    await markActive?.(buildId);
    await history.save({
      id: buildId,
      projectId,
      workflowId: config.id,
      workflowName: config.name,
      projectName: storedEntity?.project.name ?? stored.project,
      status: "running",
      version,
      startTime,
      steps: liveSteps,
      totalSteps: workflow.steps.length,
      completedSteps: 0,
      failedSteps: 0,
      cancelledSteps: 0,
      logs: [],
      artifacts: [],
      deliveries: [],
      metadata: { replay },
      createdAt: startTime,
      updatedAt: startTime,
    });
  }
  let historyWriteTimer: ReturnType<typeof setTimeout> | undefined;
  let historyWriteTail: Promise<void> = Promise.resolve();
  const writeLiveHistory = () => {
    if (!persistHistory) return;
    const steps = liveSteps.map((step) => ({ ...step, logs: [...step.logs] }));
    const logs = [...liveLogs];
    historyWriteTail = historyWriteTail
      .then(async () => {
        await history.update(
          buildId,
          {
            steps,
            logs,
            completedSteps: steps.filter((step) => step.status === "completed").length,
            failedSteps: steps.filter(
              (step) => step.status === "failed" || step.status === "skipped",
            ).length,
            cancelledSteps: steps.filter((step) => step.status === "cancelled").length,
          },
          projectId,
        );
      })
      .catch((error) => {
        logger().error(`Failed to update workflow history for ${buildId}:`, error);
      });
  };
  const scheduleLiveHistory = () => {
    if (historyWriteTimer) return;
    historyWriteTimer = setTimeout(() => {
      historyWriteTimer = undefined;
      writeLiveHistory();
    }, 200);
  };
  const flushLiveHistory = async () => {
    if (historyWriteTimer) {
      clearTimeout(historyWriteTimer);
      historyWriteTimer = undefined;
      writeLiveHistory();
    }
    await historyWriteTail;
  };
  const observedSteps = new Map<
    string,
    "pending" | "running" | "completed" | "failed" | "cancelled" | "skipped"
  >(workflow.steps.map((step) => [step.id, "pending"]));
  const completedSteps = new Set<string>();
  const onEvent = (event: WorkflowEvent) => {
    if (event.type === "step.started") observedSteps.set(event.stepId, "running" as const);
    if (event.type === "step.completed") {
      observedSteps.set(event.stepId, "completed" as const);
      liveArtifacts.push(...event.artifacts);
      completedSteps.add(event.stepId);
    }
    if (event.type === "step.failed")
      observedSteps.set(
        event.stepId,
        options.signal?.aborted ? ("cancelled" as const) : ("failed" as const),
      );
    if (event.type === "step.skipped") observedSteps.set(event.stepId, "skipped" as const);
    applyWorkflowEventToHistory(liveSteps, liveLogs, event);
    if (persistHistory) scheduleLiveHistory();
    options.onEvent?.(event);
  };
  const temporaryRunRoot =
    options.persist === false
      ? await new PipelabContext({
          userDataPath: context.userDataPath,
          temporaryDirectory: tmpdir(),
        }).createTempFolder("pipelab-workflow-")
      : undefined;
  const pruneOldRuns = async () => {
    if (!persistHistory) return;
    try {
      await applyRetention(history, {
        projectId,
        workflowId: config.id,
        policy: config.settings?.retention,
        keepId: buildId,
      });
    } catch (error) {
      logger().warn(`Failed to apply retention for workflow ${config.id}:`, error);
    }
  };
  const destinationLabels = new Map(
    config.destinations.map((destination) => [
      destination.id,
      destination.name?.trim() ||
        prepared.registry.destinations?.find((definition) => definition.id === destination.provider)
          ?.label ||
        destination.provider,
    ]),
  );
  /** Announces how the run ended to the workflow's notification targets; it never throws. */
  const announce = (
    outcome: "success" | "failure" | "cancelled",
    details: Pick<ReleaseNotificationEvent, "destinations" | "error">,
  ) =>
    dispatchRunNotifications({
      config,
      registry: prepared.registry,
      providers: builtInProviders,
      connectionValues: valueResolver.connectionValues,
      outcome,
      event: {
        workflow: config.name,
        status: outcome === "success" ? "success" : "failure",
        version,
        durationMs: Date.now() - startTime,
        ...details,
        ...(details.error ? { error: valueResolver.redactString(details.error) } : {}),
      },
      redactString: valueResolver.redactString,
      warn: (message) => logger().warn(message),
    });
  let result: WorkflowResult;
  let preflightOutcomes: PreflightOutcome[] | undefined;
  const preflightMetadata = () =>
    skipPreflight
      ? { preflight: "skipped" }
      : preflightOutcomes
        ? {
            preflight: valueResolver.redactObject(
              preflightOutcomes.map(({ destinationId, destination, result }) =>
                Object.assign({ destinationId, destination }, result),
              ),
            ),
          }
        : {};
  try {
    await options.onRunCreated?.(buildId);
    const workspaceRoot = temporaryRunRoot
      ? join(temporaryRunRoot, "workspace")
      : context.getArtifactsPath("workflow", buildId);
    const buildStagingRoot = temporaryRunRoot
      ? join(temporaryRunRoot, "staging")
      : context.getArtifactsPath(config.project, "workflow-staging", buildId);
    await Promise.all([
      mkdir(workspaceRoot, { recursive: true }),
      ...(hasEnabledBeforeBuildHooks ? [mkdir(buildStagingRoot, { recursive: true })] : []),
    ]);
    const workflowContext = temporaryRunRoot
      ? new PipelabContext({
          userDataPath: context.userDataPath,
          releaseTag: context.releaseTag,
          temporaryDirectory: temporaryRunRoot,
        })
      : context;
    options.signal?.throwIfAborted();
    const runtimeOptions = { signal: options.signal, onProgress: options.logger?.info };
    const node = await ensureNodeJS(workflowContext, undefined, runtimeOptions);
    options.signal?.throwIfAborted();
    const pnpm = await ensurePNPM(workflowContext, undefined, runtimeOptions);
    options.signal?.throwIfAborted();
    const services: ProviderServices = {
      context: workflowContext,
      executables: { node, pnpm },
      run: {
        id: buildId,
        workflowId: config.id,
        projectId: config.project,
        releaseVersion: version,
      },
      workflowCachePath: temporaryRunRoot
        ? join(temporaryRunRoot, "cache")
        : context.getCachePath(CacheFolder.Projects, config.project, buildId),
    };
    const tasks = createPipelabWorkflowTasks(
      services,
      createWorkflowTaskRegistry(workflowTaskFactories, services),
    );
    tasks[PREFLIGHT_TASK_ID] = createPreflightTask({
      scope: preflightScope,
      run: { valueResolver, services },
      onOutcomes: (outcomes) => {
        preflightOutcomes = outcomes;
      },
      // A run that keeps no data does not leave its findings in the Connections list either.
      onConnectionTested: persistHistory
        ? ({ pluginName, values }, result) =>
            recordConnectionTest(context, pluginName, values, result)
        : undefined,
    });
    // tslog's level methods take either a message or a fields object first, while the workflow
    // logger contract is variadic `unknown`, so the first argument is narrowed here.
    const emit = (level: "info" | "warn" | "error", [first, ...rest]: unknown[]) => {
      if (typeof first === "object" && first !== null) logger()[level](first, undefined, ...rest);
      else logger()[level](String(first ?? ""), ...rest);
    };
    const workflowLogger = options.logger ?? {
      info: (...args: unknown[]) => emit("info", args),
      warn: (...args: unknown[]) => emit("warn", args),
      error: (...args: unknown[]) => emit("error", args),
    };
    result = await runWorkflow(workflow, {
      host: createLocalHost(workspaceRoot, {
        logger: workflowLogger,
      }),
      variables: { version, workspace: workspaceRoot, buildStaging: buildStagingRoot },
      env: runEnvironment,
      connectionValues: valueResolver.connectionValues,
      connectionRequirements,
      requiredEnvironmentVariables,
      version,
      buildId,
      tasks,
      services,
      signal: options.signal,
      onEvent,
    });
  } catch (error) {
    if (historyWriteTimer) {
      clearTimeout(historyWriteTimer);
      historyWriteTimer = undefined;
    }
    await flushLiveHistory();
    const finalStatus = options.signal?.aborted ? ("cancelled" as const) : ("failed" as const);
    const steps = liveSteps.map(({ progress: _unfinished, ...step }) => ({
      ...step,
      status:
        observedSteps.get(step.id) === "completed"
          ? ("completed" as const)
          : observedSteps.get(step.id) === "skipped"
            ? ("skipped" as const)
            : finalStatus === "cancelled"
              ? ("cancelled" as const)
              : observedSteps.get(step.id) === "running" || observedSteps.get(step.id) === "failed"
                ? ("failed" as const)
                : step.status,
      ...(observedSteps.get(step.id) === "running" ||
      observedSteps.get(step.id) === "failed" ||
      finalStatus === "cancelled"
        ? { endTime: Date.now() }
        : {}),
    }));
    const errorMessage = valueResolver.redactString(
      error instanceof Error ? error.message : String(error),
    );
    if (persistHistory) {
      await history.update(
        buildId,
        {
          status: finalStatus,
          endTime: Date.now(),
          duration: Date.now() - startTime,
          steps,
          artifacts: valueResolver.redactObject(
            historyArtifacts({
              artifacts:
                config.settings?.keepFailedArtifacts === false
                  ? []
                  : await measureArtifacts(
                      selectReleaseHookArtifacts(workflow, liveArtifacts, completedSteps),
                    ),
            }),
          ),
          logs: [...liveLogs],
          completedSteps: steps.filter((step) => step.status === "completed").length,
          failedSteps: steps.filter((step) => step.status === "failed" || step.status === "skipped")
            .length,
          cancelledSteps: steps.filter((step) => step.status === "cancelled").length,
          metadata: { replay, ...preflightMetadata() },
          error: {
            message: errorMessage,
            code:
              error instanceof Error && error.name === "PreflightFailedError"
                ? "PREFLIGHT_FAILED"
                : finalStatus === "cancelled"
                  ? "CANCELLED"
                  : "FAILED",
            timestamp: Date.now(),
          },
        },
        projectId,
      );
    }
    await pruneOldRuns();
    await announce(finalStatus === "cancelled" ? "cancelled" : "failure", {
      error: errorMessage,
      destinations: steps.flatMap((step) =>
        step.destinationId && (step.status === "completed" || step.status === "failed")
          ? [
              {
                destinationId: step.destinationId,
                name: destinationLabels.get(step.destinationId) ?? step.destinationId,
                status: step.status,
                ...(step.status === "failed" && step.error?.message
                  ? { error: step.error.message }
                  : {}),
              },
            ]
          : [],
      ),
    });
    const safeError = new Error(errorMessage);
    if (error instanceof Error) safeError.name = valueResolver.redactString(error.name);
    throw safeError;
  } finally {
    if (historyWriteTimer) clearTimeout(historyWriteTimer);
    await historyWriteTail;
    if (temporaryRunRoot) await rm(temporaryRunRoot, { recursive: true, force: true });
  }
  await flushLiveHistory();
  result.artifacts = await measureArtifacts(
    selectReleaseHookArtifacts(workflow, result.artifacts, completedSteps),
  );
  const historyUpdate = valueResolver.redactObject({
    status: result.status,
    endTime: Date.now(),
    duration: Date.now() - startTime,
    artifacts: historyArtifacts(result),
    // Name each delivery's destination as configured, so the run page can show it later even
    // if the workflow is renamed or edited.
    deliveries: result.deliveries.map((delivery) => ({
      ...delivery,
      destinationName:
        delivery.destinationName ??
        config.destinations
          .find((destination) => destination.id === delivery.destinationId)
          ?.name?.trim() ??
        undefined,
    })),
    output: result.outputs,
    logs: [...liveLogs],
    steps: Object.values(result.steps).map((step) => {
      const live = liveSteps.find((candidate) => candidate.id === step.id);
      return {
        ...live,
        id: step.id,
        name: step.id,
        uses: step.uses,
        status: step.status,
        startTime: step.startedAt,
        endTime: step.completedAt,
        duration: step.duration,
        phases: step.phases,
        diagnostics: step.diagnostics,
        logs: live?.logs ?? [],
        output: step.outputs,
        error: step.error
          ? {
              message: step.error.message,
              code: stepErrorCode(step.error.name),
              timestamp: step.completedAt,
            }
          : undefined,
        ...(step.blockedBy?.length ? { blockedBy: step.blockedBy } : {}),
      };
    }),
    completedSteps: Object.values(result.steps).filter((step) => step.status === "completed")
      .length,
    failedSteps: Object.values(result.steps).filter(
      (step) => step.status === "failed" || step.status === "skipped",
    ).length,
    cancelledSteps: 0,
    metadata: { replay, ...preflightMetadata() },
  });
  if (persistHistory) {
    await history.update(buildId, historyUpdate, projectId);
  }
  await pruneOldRuns();
  const failedSteps = Object.values(result.steps).filter((step) => step.status === "failed");
  await announce(result.status === "completed" ? "success" : "failure", {
    destinations: result.deliveries.map((delivery) => ({
      destinationId: delivery.destinationId,
      name:
        delivery.destinationName ??
        destinationLabels.get(delivery.destinationId) ??
        delivery.destinationId,
      status: delivery.status,
      ...(delivery.error ? { error: delivery.error } : {}),
    })),
    ...(result.status === "completed"
      ? {}
      : {
          error:
            failedSteps
              .map((step) => step.error?.message)
              .filter(Boolean)
              .join("\n") || "The run completed with errors.",
        }),
  });
  return {
    result,
    safeResult: valueResolver.redactObject(result),
    runId: buildId,
  };
};

const activeRuns = new WorkflowRunCancellationRegistry();
const connectionTestPrompts = new ConnectionTestPrompts();

/** Abort every in-flight workflow run (used when the hosting process shuts down). */
export const cancelAllWorkflowRuns = () => {
  activeRuns.cancelAll();
  connectionTestPrompts.cancelAll();
};

export const registerWorkflowHandlers = (context: PipelabContext) => {
  const { handle } = useAPI();
  const { logger } = useLogger();
  handle(
    "release:catalog:get",
    async (_, { send }) =>
      await send({ type: "end", data: { type: "success", result: catalog() } }),
  );
  handle("release:source:inspect", async (_, { send, value }) => {
    try {
      const source = registry().sources.find((candidate) => candidate.id === value.provider);
      if (!source) throw new Error(`Unknown source provider: ${value.provider}`);
      const result = source.inspect
        ? await source.inspect(value.config, { host: host(), refreshOptions: value.refreshOptions })
        : { issues: [] };
      await send({ type: "end", data: { type: "success", result } });
    } catch (error) {
      await send({
        type: "end",
        data: { type: "error", ipcError: error instanceof Error ? error.message : String(error) },
      });
    }
  });
  const runSourceCheck = async (
    registry: "sourceChecks" | "sourceReconnects",
    activity: string,
    { provider, config }: ReleaseSourceTestInput,
  ): Promise<PreflightResult> => {
    const check = builtInProviders.find((candidate) => candidate[registry]?.[provider])?.[
      registry
    ]?.[provider];
    if (!check) return { status: "unverifiable", reason: "This source has nothing to do here." };
    return check({ config, services: contextOnlyServices(context, activity) }).catch(
      (error: unknown): PreflightResult => ({
        status: "unverifiable",
        reason: error instanceof Error ? error.message : String(error),
      }),
    );
  };
  handle("release:source:test", async (_, { send, value }) => {
    const result = await runSourceCheck("sourceChecks", "testing a source", value);
    await send({ type: "end", data: { type: "success", result } });
  });
  handle("release:source:reconnect", async (_, { send, value }) => {
    const result = await runSourceCheck("sourceReconnects", "reconnecting a source", value);
    await send({ type: "end", data: { type: "success", result } });
  });
  handle("release:producer:inspect", async (_, { send, value }) => {
    try {
      const producer = registry().producers.find((candidate) => candidate.id === value.provider);
      if (!producer) throw new Error(`Unknown producer provider: ${value.provider}`);
      const result = producer.inspect
        ? await producer.inspect(value.config, { host: host(), sourceConfig: value.sourceConfig })
        : { issues: [] };
      await send({ type: "end", data: { type: "success", result } });
    } catch (error) {
      await send({
        type: "end",
        data: { type: "error", ipcError: error instanceof Error ? error.message : String(error) },
      });
    }
  });
  handle(
    "release:validate",
    async (_, { send, value }) =>
      await send({
        type: "end",
        data: { type: "success", result: { issues: issuesFor(value.config) } },
      }),
  );
  handle(
    "release:plan",
    async (_, { send, value }) =>
      await send({
        type: "end",
        data: {
          type: "success",
          result: value.includeBuildSettings
            ? await planReleaseForEditor(value.config, registry(), { host: host() })
            : planReleaseForHost(value.config, registry(), { host: host() }).plan,
        },
      }),
  );
  handle(
    "release:resolve-defaults",
    async (_, { send, value }) =>
      await send({
        type: "end",
        data: {
          type: "success",
          result: resolveReleaseDefaults(value.config, registry(), { host: host() }),
        },
      }),
  );
  handle("connection:test", async (_, { send, value }) => {
    const result = await testConnection(builtInProviders, context, value, {
      interactive: true,
      report: (progress) => void send({ type: "progress", data: progress }),
      prompt: connectionTestPrompts.promptFor({
        open: (data) => void send({ type: "prompt", data }),
        close: (id) => void send({ type: "prompt-closed", data: { id } }),
      }),
    });
    await recordConnectionTest(context, value.pluginName, value.values, result);
    await send({ type: "end", data: { type: "success", result } });
  });
  handle("connection:test:answer", async (_, { send, value }) => {
    connectionTestPrompts.answer(value);
    await send({ type: "end", data: { type: "success", result: "ok" } });
  });
  handle("connection:discover", async (_, { send, value }) => {
    await send({
      type: "end",
      data: { type: "success", result: await discoverConnection(builtInProviders, context, value) },
    });
  });
  handle("connection:test-states", async (_, { send, value }) => {
    await send({
      type: "end",
      data: { type: "success", result: await readConnectionTestStates(context, value.hashes) },
    });
  });
  handle("workflow:execute", async (_, { send, value }) => {
    const controller = new AbortController();
    let runId: string | undefined;
    try {
      const execution = await executeWorkflow(context, value.name, {
        release: value.release,
        env: value.env,
        connectionValues: value.connectionValues,
        connectionOverrides: value.connectionOverrides,
        skipPreflight: value.skipPreflight,
        destinations: value.destinations,
        signal: controller.signal,
        onRunCreated: (id) => {
          runId = id;
          activeRuns.register(id, controller);
          return send({ type: "workflow-run", data: { runId: id } });
        },
        onEvent: (event) => void send({ type: "workflow-event", data: event }),
      });
      await send({
        type: "end",
        data: {
          type: "success",
          result: { result: execution.safeResult, runId: execution.runId },
        },
      });
    } catch (error) {
      logger().error("Release workflow failed:", error);
      await send({
        type: "end",
        data: {
          type: "error",
          code: controller.signal.aborted ? "canceled" : "error",
          ipcError: error instanceof Error ? error.message : String(error),
        },
      });
    } finally {
      if (runId) activeRuns.remove(runId, controller);
    }
  });
  handle(
    "workflow:cancel",
    async (_, { send, value }) =>
      await send({
        type: "end",
        data: { type: "success", result: { result: activeRuns.cancel(value.runId) ? "ok" : "ko" } },
      }),
  );
  handle("pipelab-cloud:artifact-download-url", async (_, { send, value }) => {
    try {
      await send({
        type: "end",
        data: {
          type: "success",
          result: {
            url: await getPipelabCloudDownloadUrl(context, String(value.hostedArtifactId || "")),
          },
        },
      });
    } catch (error) {
      await send({
        type: "end",
        data: { type: "error", ipcError: error instanceof Error ? error.message : String(error) },
      });
    }
  });
};
