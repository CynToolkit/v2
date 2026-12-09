import type { WorkflowStep } from "@pipelab/workflow-runtime";
import type { CompiledArtifact, ReleaseHook, ReleaseHookStage } from "./types";

export interface CompileReleaseHooksOptions {
  stage: Exclude<ReleaseHookStage, "beforeBuild">;
  hooks?: ReleaseHook[];
  scope: { profileId: string; targetId: string } | { destinationId: string; slotId?: string };
  artifact?: CompiledArtifact;
  needs?: string[];
}

export interface ProviderRef {
  id: string;
}

export interface IsSourceRefResult {
  source: true;
}

interface CompileErrorsPlanIssues {
  severity: string;
  message: string;
}

export interface CompileErrorsPlan {
  issues: Array<CompileErrorsPlanIssues>;
}

export interface CompileBeforeBuildHooksResult {
  steps: WorkflowStep[];
  artifact: CompiledArtifact;
}
