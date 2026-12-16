import type { BuildHistoryEntry } from "../build-history";
import type { PlanRetentionInput } from "./retention.types";
import type { ReleaseRetentionLimits } from "./types";

const DAY_MS = 24 * 60 * 60 * 1000;

export interface RetentionPlan {
  /** Runs whose data is deleted together with their artifacts; their summary stays in history. */
  deleteRuns: BuildHistoryEntry[];
  /** Runs that stay in history but lose their artifacts. */
  deleteArtifacts: BuildHistoryEntry[];
}

/** What a run's stored artifacts weigh, from the sizes recorded in its history entry. */
export const artifactBytes = (entry: BuildHistoryEntry) =>
  (entry.artifacts ?? []).reduce(
    (sum, artifact) =>
      sum + ("size" in artifact && typeof artifact.size === "number" ? artifact.size : 0),
    0,
  );

const isFailure = (entry: BuildHistoryEntry) =>
  entry.status === "failed" || entry.status === "completed-with-errors";

/**
 * Applies a workflow's retention policy to its finished runs whose data is still stored. The run
 * that just finished and running runs are never selected, and neither is the newest successful run unless
 * `keepLatestSuccessful` is turned off. Run counts include the run that just finished.
 */
export const planRetention = (
  entries: readonly BuildHistoryEntry[],
  { workflowId, keepId, policy, now = Date.now() }: PlanRetentionInput,
): RetentionPlan => {
  const plan: RetentionPlan = { deleteRuns: [], deleteArtifacts: [] };
  if (!policy) return plan;
  const runs = entries
    .filter(
      (entry) =>
        entry.workflowId === workflowId && entry.status !== "running" && !entry.dataDeleted,
    )
    .toSorted((a, b) => b.createdAt - a.createdAt);
  const latestSuccessful =
    policy.keepLatestSuccessful === false
      ? undefined
      : runs.find((entry) => entry.status === "completed");
  const exceeds = (
    entry: BuildHistoryEntry,
    index: number,
    rules: ReleaseRetentionLimits | undefined,
  ) =>
    rules !== undefined &&
    ((rules.maxRuns !== undefined && index >= rules.maxRuns) ||
      (rules.maxAgeDays !== undefined && now - entry.createdAt > rules.maxAgeDays * DAY_MS));

  runs.forEach((entry, index) => {
    if (entry.id === keepId || entry.id === latestSuccessful?.id) return;
    const failedTooOld =
      policy.failedMaxAgeDays !== undefined &&
      isFailure(entry) &&
      now - entry.createdAt > policy.failedMaxAgeDays * DAY_MS;
    if (exceeds(entry, index, policy.history) || failedTooOld) plan.deleteRuns.push(entry);
    else if (exceeds(entry, index, policy.artifacts) && (entry.artifacts?.length ?? 0) > 0)
      plan.deleteArtifacts.push(entry);
  });
  return plan;
};
