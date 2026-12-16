// Build History Storage Types and Interfaces
import type { SandboxFolder } from "@pipelab/constants";
import type {
  ArtifactInstance as WorkflowArtifactInstance,
  WorkflowPhaseResult,
  WorkflowDeliveryResult,
  WorkflowStepProgress,
} from "@pipelab/workflow-runtime";

export interface BuildHistoryFolderUsage {
  name: SandboxFolder;
  label: string;
  size: number;
}

export interface BuildHistoryDiskUsage {
  total: number;
  free: number;
  pipelab: number;
  folders: BuildHistoryFolderUsage[];
}

/** Disk and history usage shown on the Advanced settings page. */
export interface BuildHistoryStorageInfo {
  totalEntries: number;
  totalSize: number;
  oldestEntry?: number;
  newestEntry?: number;
  numberOfProjects: number;
  userDataPath: string;
  disk: BuildHistoryDiskUsage;
}

export interface ExecutionStep {
  id: string;
  name: string;
  uses?: string;
  status: "pending" | "running" | "completed" | "failed" | "cancelled" | "skipped";
  startTime: number;
  endTime?: number;
  duration?: number;
  logs: LogEntry[];
  error?: ExecutionError;
  output?: Record<string, unknown>;
  destinationId?: string;
  serviceId?: string;
  destinationName?: string;
  slotId?: string;
  artifact?: string;
  phases?: WorkflowPhaseResult[];
  /** What the step is doing while it runs; dropped once it ends. */
  progress?: WorkflowStepProgress;
  diagnostics?: string[];
  /** Steps whose failure or skip stopped this step from running. */
  blockedBy?: string[];
}

export interface ExecutionError {
  message: string;
  stack?: string;
  code?: string;
  timestamp: number;
}

export interface LogEntry {
  id: string;
  timestamp: number;
  level: "debug" | "info" | "warn" | "error";
  message: string;
  source?: string;
  data?: Record<string, unknown>;
}

export interface BuildHistoryEntry {
  id: string;
  projectId: string;
  workflowId?: string;
  workflowName?: string;
  projectName: string;
  projectPath?: string;
  cachePath?: string;
  status: "running" | "completed" | "completed-with-errors" | "failed" | "cancelled";
  version?: string;
  startTime: number;
  endTime?: number;
  duration?: number;
  steps: ExecutionStep[];
  totalSteps: number;
  completedSteps: number;
  failedSteps: number;
  cancelledSteps: number;
  logs: LogEntry[];
  error?: ExecutionError;
  output?: Record<string, unknown>;
  metadata?: Record<string, unknown>;
  userId?: string;
  createdAt: number;
  updatedAt: number;
  artifacts?: Array<WorkflowArtifactInstance>;
  deliveries?: WorkflowDeliveryResult[];
  /**
   * The run's data (steps, logs, output, artifacts and its folders) was deleted, by hand, with the
   * CLI or by a retention policy. The entry stays as a summary: status, timing, version, deliveries.
   */
  dataDeleted?: boolean;
}

/** What the dashboard reads about a run: its summary, never the steps or logs. */
export type DashboardRun = Pick<
  BuildHistoryEntry,
  | "id"
  | "projectId"
  | "workflowId"
  | "workflowName"
  | "status"
  | "version"
  | "startTime"
  | "endTime"
  | "duration"
  | "deliveries"
>;

export const toDashboardRun = (entry: BuildHistoryEntry): DashboardRun => ({
  id: entry.id,
  projectId: entry.projectId,
  ...(entry.workflowId ? { workflowId: entry.workflowId } : {}),
  ...(entry.workflowName ? { workflowName: entry.workflowName } : {}),
  status: entry.status,
  ...(entry.version ? { version: entry.version } : {}),
  startTime: entry.startTime,
  ...(entry.endTime !== undefined ? { endTime: entry.endTime } : {}),
  ...(entry.duration !== undefined ? { duration: entry.duration } : {}),
  ...(entry.deliveries ? { deliveries: entry.deliveries } : {}),
});

/**
 * What a run produced. It is kept in its own file, apart from the run's summary in the project's
 * history, so deleting a run's data removes this and leaves the summary.
 */
export interface RunDetail {
  steps: BuildHistoryEntry["steps"];
  logs: BuildHistoryEntry["logs"];
  output?: BuildHistoryEntry["output"];
  metadata?: BuildHistoryEntry["metadata"];
  cachePath?: string;
}

export const RUN_DETAIL_VERSION = "1.0.0" as const;
export interface RunDetailDocument extends RunDetail {
  version: typeof RUN_DETAIL_VERSION;
}

/** The entry fields that belong to the run's detail rather than to its summary. */
export const RUN_DETAIL_KEYS = ["steps", "logs", "output", "metadata", "cachePath"] as const;

/** An entry that still carries its detail itself, as history written before the split does. */
export const hasRunDetail = (entry: BuildHistoryEntry): boolean =>
  entry.steps.length > 0 ||
  entry.logs.length > 0 ||
  RUN_DETAIL_KEYS.some((key) => key !== "steps" && key !== "logs" && entry[key] !== undefined);

/** Splits an entry into the summary stored in the project's history and the detail stored apart. */
export const splitRun = (
  entry: BuildHistoryEntry,
): { summary: BuildHistoryEntry; detail: RunDetail } => {
  const { steps, logs, output, metadata, cachePath, ...rest } = entry;
  return {
    summary: { ...rest, steps: [], logs: [] },
    detail: {
      steps,
      logs,
      ...(output !== undefined ? { output } : {}),
      ...(metadata !== undefined ? { metadata } : {}),
      ...(cachePath !== undefined ? { cachePath } : {}),
    },
  };
};

/** A summary with its detail; a detail that is missing leaves whatever the summary carries. */
export const withRunDetail = (
  summary: BuildHistoryEntry,
  detail: Partial<RunDetail>,
): BuildHistoryEntry => ({
  ...summary,
  steps: detail.steps ?? summary.steps,
  logs: detail.logs ?? summary.logs,
  ...(detail.output !== undefined ? { output: detail.output } : {}),
  ...(detail.metadata !== undefined ? { metadata: detail.metadata } : {}),
  ...(detail.cachePath !== undefined ? { cachePath: detail.cachePath } : {}),
});

export const BUILD_HISTORY_VERSION = "1.0.0" as const;
export interface BuildHistoryDocument {
  version: typeof BUILD_HISTORY_VERSION;
  entries: BuildHistoryEntry[];
}

export class BuildHistoryParseError extends Error {
  constructor(
    public readonly path: string,
    message: string,
  ) {
    super(`${path}: ${message}`);
    this.name = "BuildHistoryParseError";
  }
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const isNonEmptyString = (value: unknown): value is string =>
  typeof value === "string" && value.trim().length > 0;
const isFiniteNumber = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value);

const parseError = (value: unknown, path: string): void => {
  if (!isRecord(value) || !isNonEmptyString(value.message) || !isFiniteNumber(value.timestamp))
    throw new BuildHistoryParseError(path, "error has an invalid shape");
  if (value.stack !== undefined && typeof value.stack !== "string")
    throw new BuildHistoryParseError(`${path}.stack`, "must be a string");
  if (value.code !== undefined && typeof value.code !== "string")
    throw new BuildHistoryParseError(`${path}.code`, "must be a string");
};

const parseLog = (value: unknown, path: string): void => {
  const levels = ["debug", "info", "warn", "error"];
  if (
    !isRecord(value) ||
    !isNonEmptyString(value.id) ||
    !isFiniteNumber(value.timestamp) ||
    typeof value.message !== "string" ||
    typeof value.level !== "string" ||
    !levels.includes(value.level)
  )
    throw new BuildHistoryParseError(path, "log has an invalid shape");
  if (value.source !== undefined && typeof value.source !== "string")
    throw new BuildHistoryParseError(`${path}.source`, "must be a string");
  if (value.data !== undefined && !isRecord(value.data))
    throw new BuildHistoryParseError(`${path}.data`, "must be an object");
};

const parsePhase = (value: unknown, path: string): void => {
  const statuses = [
    "pending",
    "running",
    "completed",
    "skipped",
    "failed",
    "not-reached",
    "not-reported",
  ];
  if (
    !isRecord(value) ||
    !isNonEmptyString(value.id) ||
    !isNonEmptyString(value.title) ||
    typeof value.status !== "string" ||
    !statuses.includes(value.status) ||
    !Array.isArray(value.warnings) ||
    value.warnings.some((warning) => typeof warning !== "string")
  )
    throw new BuildHistoryParseError(path, "phase has an invalid shape");
  for (const key of ["startedAt", "completedAt", "duration"])
    if (value[key] !== undefined && !isFiniteNumber(value[key]))
      throw new BuildHistoryParseError(`${path}.${key}`, "must be a finite number");
  if (value.message !== undefined && typeof value.message !== "string")
    throw new BuildHistoryParseError(`${path}.message`, "must be a string");
  if (value.error !== undefined) {
    if (
      !isRecord(value.error) ||
      !isNonEmptyString(value.error.name) ||
      typeof value.error.message !== "string"
    )
      throw new BuildHistoryParseError(`${path}.error`, "has an invalid shape");
  }
};

const parseArtifactDescriptor = (value: unknown, path: string): void => {
  if (
    !isRecord(value) ||
    !["project", "application", "files"].includes(String(value.kind)) ||
    !["file", "directory", "archive"].includes(String(value.container))
  )
    throw new BuildHistoryParseError(path, "has an invalid shape");
  if (
    value.capabilities !== undefined &&
    (!Array.isArray(value.capabilities) ||
      value.capabilities.some((capability) => typeof capability !== "string"))
  )
    throw new BuildHistoryParseError(`${path}.capabilities`, "must be an array of strings");
  for (const key of ["technology", "platform", "architecture", "format"])
    if (value[key] !== undefined && typeof value[key] !== "string")
      throw new BuildHistoryParseError(`${path}.${key}`, "must be a string");
};

const parseArtifactCloud = (value: unknown, path: string): void => {
  if (
    !isRecord(value) ||
    !isNonEmptyString(value.hostedArtifactId) ||
    !isNonEmptyString(value.uploadedAt)
  )
    throw new BuildHistoryParseError(path, "has an invalid hosted-artifact shape");
  if (value.shareUrl !== undefined && !isNonEmptyString(value.shareUrl))
    throw new BuildHistoryParseError(`${path}.shareUrl`, "must be a non-empty string");
};

const parseArtifact = (value: unknown, path: string): void => {
  if (!isRecord(value)) throw new BuildHistoryParseError(path, "artifact must be an object");

  if (
    !isNonEmptyString(value.id) ||
    !isNonEmptyString(value.path) ||
    !isNonEmptyString(value.stepId) ||
    !isNonEmptyString(value.artifact)
  )
    throw new BuildHistoryParseError(path, "artifact requires id, path, stepId, and artifact");
  parseArtifactDescriptor(value.descriptor, `${path}.descriptor`);
  for (const key of ["version", "stepId", "artifact", "checksum"])
    if (value[key] !== undefined && typeof value[key] !== "string")
      throw new BuildHistoryParseError(`${path}.${key}`, "must be a string");
  if (value.size !== undefined && !isFiniteNumber(value.size))
    throw new BuildHistoryParseError(`${path}.size`, "must be a finite number");
  if (value.cloud !== undefined) parseArtifactCloud(value.cloud, `${path}.cloud`);
};

const assertEntry: (value: unknown, path: string) => asserts value is BuildHistoryEntry = (
  value,
  path,
) => {
  if (!isRecord(value)) throw new BuildHistoryParseError(path, "run entry must be an object");
  for (const key of ["id", "projectId"])
    if (!isNonEmptyString(value[key]))
      throw new BuildHistoryParseError(`${path}.${key}`, "must be a string");
  if (typeof value.projectName !== "string")
    throw new BuildHistoryParseError(`${path}.projectName`, "must be a string");
  if (value.projectPath !== undefined && typeof value.projectPath !== "string")
    throw new BuildHistoryParseError(`${path}.projectPath`, "must be a string");
  for (const key of ["workflowId", "workflowName", "cachePath", "version", "userId"])
    if (value[key] !== undefined && typeof value[key] !== "string")
      throw new BuildHistoryParseError(`${path}.${key}`, "must be a string");
  if (
    typeof value.status !== "string" ||
    !["running", "completed", "completed-with-errors", "failed", "cancelled"].includes(value.status)
  )
    throw new BuildHistoryParseError(`${path}.status`, "has an unsupported value");
  for (const key of [
    "startTime",
    "totalSteps",
    "completedSteps",
    "failedSteps",
    "cancelledSteps",
    "createdAt",
    "updatedAt",
  ])
    if (!isFiniteNumber(value[key]))
      throw new BuildHistoryParseError(`${path}.${key}`, "must be a finite number");
  for (const key of ["endTime", "duration"])
    if (value[key] !== undefined && !isFiniteNumber(value[key]))
      throw new BuildHistoryParseError(`${path}.${key}`, "must be a finite number");
  if (value.dataDeleted !== undefined && typeof value.dataDeleted !== "boolean")
    throw new BuildHistoryParseError(`${path}.dataDeleted`, "must be a boolean");
  for (const key of ["output", "metadata"])
    if (value[key] !== undefined && !isRecord(value[key]))
      throw new BuildHistoryParseError(`${path}.${key}`, "must be an object");
  if (!Array.isArray(value.steps) || !Array.isArray(value.logs))
    throw new BuildHistoryParseError(path, "steps and logs must be arrays");
  const stepStatuses = new Set([
    "pending",
    "running",
    "completed",
    "failed",
    "cancelled",
    "skipped",
  ]);
  value.steps.forEach((step, index) => {
    if (!isRecord(step) || !isNonEmptyString(step.id) || !isNonEmptyString(step.name))
      throw new BuildHistoryParseError(`${path}.steps.${index}`, "step requires id and name");
    if (typeof step.status !== "string" || !stepStatuses.has(step.status))
      throw new BuildHistoryParseError(`${path}.steps.${index}.status`, "has an unsupported value");
    if (!isFiniteNumber(step.startTime) || !Array.isArray(step.logs))
      throw new BuildHistoryParseError(
        `${path}.steps.${index}`,
        "step requires numeric startTime and logs array",
      );
    if (step.endTime !== undefined && !isFiniteNumber(step.endTime))
      throw new BuildHistoryParseError(`${path}.steps.${index}.endTime`, "must be a finite number");
    if (step.duration !== undefined && !isFiniteNumber(step.duration))
      throw new BuildHistoryParseError(
        `${path}.steps.${index}.duration`,
        "must be a finite number",
      );
    for (const key of [
      "uses",
      "destinationId",
      "serviceId",
      "destinationName",
      "slotId",
      "artifact",
    ])
      if (step[key] !== undefined && typeof step[key] !== "string")
        throw new BuildHistoryParseError(`${path}.steps.${index}.${key}`, "must be a string");
    if (step.output !== undefined && !isRecord(step.output))
      throw new BuildHistoryParseError(`${path}.steps.${index}.output`, "must be an object");
    if (step.error !== undefined) parseError(step.error, `${path}.steps.${index}.error`);
    if (step.phases !== undefined) {
      if (!Array.isArray(step.phases))
        throw new BuildHistoryParseError(`${path}.steps.${index}.phases`, "must be an array");
      step.phases.forEach((phase, phaseIndex) =>
        parsePhase(phase, `${path}.steps.${index}.phases.${phaseIndex}`),
      );
    }
    if (
      step.diagnostics !== undefined &&
      (!Array.isArray(step.diagnostics) ||
        step.diagnostics.some((item) => typeof item !== "string"))
    )
      throw new BuildHistoryParseError(
        `${path}.steps.${index}.diagnostics`,
        "must be an array of strings",
      );
    step.logs.forEach((log, logIndex) => parseLog(log, `${path}.steps.${index}.logs.${logIndex}`));
  });
  value.logs.forEach((log, index) => parseLog(log, `${path}.logs.${index}`));
  if (value.error !== undefined) parseError(value.error, `${path}.error`);
  if (value.artifacts !== undefined) {
    if (!Array.isArray(value.artifacts))
      throw new BuildHistoryParseError(`${path}.artifacts`, "must be an array");
    value.artifacts.forEach((artifact, index) => {
      parseArtifact(artifact, `${path}.artifacts.${index}`);
    });
  }
  if (value.deliveries !== undefined) {
    if (!Array.isArray(value.deliveries))
      throw new BuildHistoryParseError(`${path}.deliveries`, "must be an array");
    value.deliveries.forEach((delivery, index) => {
      if (
        !isRecord(delivery) ||
        !isNonEmptyString(delivery.id) ||
        !isNonEmptyString(delivery.destinationId) ||
        !isNonEmptyString(delivery.slotId) ||
        !isNonEmptyString(delivery.artifactId) ||
        !["completed", "failed"].includes(String(delivery.status)) ||
        !isFiniteNumber(delivery.startedAt) ||
        !isFiniteNumber(delivery.completedAt) ||
        !isFiniteNumber(delivery.duration)
      )
        throw new BuildHistoryParseError(
          `${path}.deliveries.${index}`,
          "delivery has an invalid shape",
        );
      if (delivery.serviceId !== undefined && typeof delivery.serviceId !== "string")
        throw new BuildHistoryParseError(
          `${path}.deliveries.${index}.serviceId`,
          "must be a string",
        );
      if (delivery.destinationName !== undefined && typeof delivery.destinationName !== "string")
        throw new BuildHistoryParseError(
          `${path}.deliveries.${index}.destinationName`,
          "must be a string",
        );
      if (delivery.error !== undefined && typeof delivery.error !== "string")
        throw new BuildHistoryParseError(`${path}.deliveries.${index}.error`, "must be a string");
    });
  }
};

const parseEntry = (value: unknown, path: string): BuildHistoryEntry => {
  if (!isRecord(value)) throw new BuildHistoryParseError(path, "run entry must be an object");
  assertEntry(value, path);
  return value;
};

export const parseBuildHistoryDocument = (value: unknown): BuildHistoryDocument => {
  if (!isRecord(value) || value.version !== BUILD_HISTORY_VERSION || !Array.isArray(value.entries))
    throw new BuildHistoryParseError("history", "unsupported version or invalid document");
  return {
    version: BUILD_HISTORY_VERSION,
    entries: value.entries.map((entry, index) => parseEntry(entry, `entries.${index}`)),
  };
};

// Query interface supporting project and workflow filtering.
export interface BuildHistoryQuery {
  projectId?: string;
  workflowId?: string;
}

export interface BuildHistoryResponse {
  entries: BuildHistoryEntry[];
  total: number;
}

// Storage interfaces - Simplified for project-specific storage
export interface IBuildHistoryStorage {
  save(entry: BuildHistoryEntry): Promise<void>;
  get(id: string, projectId?: string): Promise<BuildHistoryEntry | undefined>;
  getAll(): Promise<BuildHistoryEntry[]>;
  getByProject(projectId: string): Promise<BuildHistoryEntry[]>;
  update(id: string, updates: Partial<BuildHistoryEntry>, projectId?: string): Promise<void>;
  delete(id: string, projectId?: string): Promise<void>;
  clear(): Promise<void>;
  getStorageInfo(): Promise<BuildHistoryStorageInfo>;
}

// Authorization and subscription types
export interface SubscriptionBenefit {
  id: string;
  name: string;
  description?: string;
}
