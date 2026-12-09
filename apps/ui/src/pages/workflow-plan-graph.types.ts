import type { IconType, ReleaseHookStage } from "@pipelab/shared";

export interface PlanPoint {
  x: number;
  y: number;
}

/** A command a release hook runs, with the stage it runs at. */
export interface PlanHook {
  stage: ReleaseHookStage;
  command: string;
}

export interface NodeCopyResult {
  label: string;
  detail?: string;
  icon?: IconType;
  badge?: string;
  hooks?: PlanHook[];
}
