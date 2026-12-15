import type { WorkflowReplayInput } from "@pipelab/core-node";
import type { ListrRendererFactory, ListrTaskWrapper } from "listr2";

/** A Listr task the workflow commands update; the context and renderers are not inspected. */
export type WorkflowListrTask = ListrTaskWrapper<
  unknown,
  ListrRendererFactory,
  ListrRendererFactory
>;

export interface RunWorkflowCommandOptions {
  userData?: string;
  json?: boolean;
  prompt?: boolean;
  detach?: boolean;
  replay?: WorkflowReplayInput;
  useProvidedConfig?: boolean;
  output?: string;
  failOnError?: boolean;
  dryRun?: boolean;
  skipPreflight?: boolean;
  skipPersistence?: boolean;
  releaseVersion?: string;
  releaseNotes?: string;
  verbose?: boolean;
  connection?: readonly string[];
  /** Ship only to these destinations (`id`, or `id:slot`) for this run. */
  destination?: readonly string[];
}

export interface RunCompletion {
  resolve: () => void;
  reject: (error: Error) => void;
}

export interface WorkflowLogs {
  stepTitle: string;
  message: string;
}
