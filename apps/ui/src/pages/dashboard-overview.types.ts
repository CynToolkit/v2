import type { BuildHistoryEntry } from "@pipelab/shared";

export interface OverviewWorkflow {
  id: string;
  name: string;
}

export interface OverviewBrokenWorkflow {
  id: string;
  error: string;
}

export type AttentionKind = "failed" | "partial" | "broken";

export interface AttentionItem {
  kind: AttentionKind;
  key: string;
  workflowId: string;
  workflowName: string;
  /** Short explanation: the failing step's error, the failed destinations, or the load error. */
  detail: string;
  run?: BuildHistoryEntry;
}

export interface OverviewTrend {
  value: number;
  /** Change against the previous period; undefined when the previous period had no data. */
  delta?: number;
}

export interface OverviewStats {
  periodDays: number;
  finishedRuns: number;
  /** Percent of finished runs that completed without errors. */
  successRate?: OverviewTrend;
  /** Median duration in milliseconds of fully successful runs. */
  medianDuration?: OverviewTrend;
  /** Runs started per day, oldest first, one entry per day of the period. */
  runsPerDay: number[];
  totalRuns: number;
  deliveries: { completed: number; failed: number };
}

export interface WorkflowHealthRow {
  workflow: OverviewWorkflow;
  lastRun?: BuildHistoryEntry;
  /** Statuses of the latest runs, oldest first. */
  recent: BuildHistoryEntry["status"][];
}

export interface DeploymentRow {
  destinationId: string;
  serviceId?: string;
  destinationName: string;
  workflowId: string;
  workflowName: string;
  /** Version of the latest run whose delivery to this destination completed. */
  version?: string;
  deployedAt?: number;
  runId?: string;
  /** A newer delivery to this destination failed, so the live version is older than the last attempt. */
  lastAttemptFailed: boolean;
  lastAttemptAt: number;
}
