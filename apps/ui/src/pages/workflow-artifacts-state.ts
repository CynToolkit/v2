import type { BuildHistoryEntry } from "@pipelab/shared";
import { artifactDisplayName } from "../utils/artifact-display";
import { runStepLabel } from "../utils/run-step-label";

export interface WorkflowArtifactViewModel {
  id: string;
  runId: string;
  runLabel: string;
  workflowName: string;
  runDate: number;
  displayName: string;
  /** The step that made it, named as the run page names it. */
  sourceStep?: string;
  releaseVersion?: string;
  platform?: string;
  architecture?: string;
  format?: string;
  kind?: string;
  size?: number;
  localPath?: string;
  hostedArtifactId?: string;
}

const toArtifactViewModel = (
  run: BuildHistoryEntry,
  artifact: NonNullable<BuildHistoryEntry["artifacts"]>[number],
): WorkflowArtifactViewModel => {
  const kind = artifact.descriptor.kind;
  const source = run.steps.find((step) => step.id === artifact.stepId);

  return {
    id: `${run.id}:${artifact.id}`,
    runId: run.id,
    runLabel: run.version
      ? `Release ${run.version}`
      : run.workflowName || run.projectName || "Workflow run",
    workflowName: run.workflowName || run.projectName || "Workflow",
    runDate: run.startTime,
    displayName: artifactDisplayName(artifact),
    ...(source ? { sourceStep: runStepLabel(source) } : {}),
    releaseVersion: run.version ?? artifact.version,
    ...(artifact.descriptor.platform ? { platform: artifact.descriptor.platform } : {}),
    ...(artifact.descriptor.architecture ? { architecture: artifact.descriptor.architecture } : {}),
    ...(artifact.descriptor.format ? { format: artifact.descriptor.format } : {}),
    ...(kind ? { kind } : {}),
    ...(typeof artifact.size === "number" && artifact.size > 0 ? { size: artifact.size } : {}),
    ...(artifact.path ? { localPath: artifact.path } : {}),
    ...(artifact.cloud?.hostedArtifactId
      ? { hostedArtifactId: artifact.cloud.hostedArtifactId }
      : {}),
  };
};

export const aggregateWorkflowArtifacts = (
  entries: BuildHistoryEntry[],
  workflowId: string,
  projectId: string,
): WorkflowArtifactViewModel[] =>
  entries
    .filter((entry) => entry.workflowId === workflowId && entry.projectId === projectId)
    .flatMap((run) => (run.artifacts ?? []).map((artifact) => toArtifactViewModel(run, artifact)))
    .sort((a, b) => b.runDate - a.runDate);
