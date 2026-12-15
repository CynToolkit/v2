import { loadStrictConnections, loadStrictProjects } from "../strict-config-persistence";
import type { ReleaseConfig } from "@pipelab/shared";
import type { PipelabContext } from "../context";
import { executeWorkflow, prepareWorkflowExecution } from "../handlers/workflow";
import { BuildHistoryStorage } from "../handlers/build-history";
import { ReleasePersistence } from "../release-persistence";
import { buildCoreReleaseRegistry } from "../release/registry";
import { resolveStoredConnectionValues } from "./connection-values";
import { watchSourcePath, type SourceWatcher } from "./source-watcher";
import type { TriggerReason } from "./trigger-scheduler";

const host = () => ({ platform: process.platform, architecture: process.arch });

/** Every saved workflow. One that cannot be read is left out: it must not stop the others. */
export const listSavedWorkflows = async (
  context: PipelabContext,
  onError: (workflowId: string, error: unknown) => void,
): Promise<ReleaseConfig[]> => {
  const repo = await loadStrictProjects(context);
  const persistence = new ReleasePersistence(context);
  const configs: ReleaseConfig[] = [];
  for (const workflow of repo.workflows ?? []) {
    try {
      configs.push(await persistence.load(workflow.id));
    } catch (error) {
      onError(workflow.id, error);
    }
  }
  return configs;
};

/** The file or folder the source reads, or nothing when the source does not name one. */
export const sourcePathOf = (config: ReleaseConfig): string | undefined => {
  const source = buildCoreReleaseRegistry().sources.find(
    (candidate) => candidate.id === config.source.provider,
  );
  const field = source?.fields?.find((item) => item.type === "file" || item.type === "directory");
  const value = field ? config.source.config[field.key] : undefined;
  return typeof value === "string" && value.trim() ? value : undefined;
};

export const watchWorkflowSource = (
  config: ReleaseConfig,
  onChange: () => void,
  onError: (error: Error) => void,
): SourceWatcher | undefined => {
  const path = sourcePathOf(config);
  return path ? watchSourcePath(path, onChange, onError) : undefined;
};

/** The version the source declares now, or nothing when it declares none. */
export const readSourceVersion = async (config: ReleaseConfig): Promise<string | undefined> => {
  const source = buildCoreReleaseRegistry().sources.find(
    (candidate) => candidate.id === config.source.provider,
  );
  const inspection = source?.inspect
    ? await source.inspect(config.source.config, { host: host() })
    : undefined;
  return inspection?.version?.trim() || undefined;
};

/** The version of the workflow's most recent build, whatever its outcome. */
export const lastBuiltVersion = async (
  context: PipelabContext,
  config: ReleaseConfig,
): Promise<string | undefined> => {
  const entries = await new BuildHistoryStorage(context).getByProject(config.project);
  return entries
    .filter((entry) => entry.workflowId === config.id && entry.version)
    .sort((a, b) => b.startTime - a.startTime)[0]?.version;
};

/**
 * Builds a workflow the way Ship does, without anyone at the editor: the version is the one the
 * project declares, and Connections are the ones saved for the workflow.
 */
export const runTriggeredWorkflow = async (
  context: PipelabContext,
  config: ReleaseConfig,
  reason: TriggerReason,
): Promise<void> => {
  if (config.settings?.prefillVersionFromSource === false)
    throw new Error(
      "an automatic build takes its version from the source, and 'Prefill the version from the source' is off.",
    );
  const version = await readSourceVersion(config);
  if (!version) throw new Error("the source does not declare a version to release.");
  const { prepared } = prepareWorkflowExecution(config, { release: { version } });
  const connectionValues = resolveStoredConnectionValues(
    config.id,
    prepared.connectionRequirements,
    await loadStrictConnections(context),
  );
  await executeWorkflow(context, `workflows/${config.id}`, {
    release: {
      version,
      description: config.description || `${config.name} (${reason})`,
    },
    connectionValues,
  });
};
