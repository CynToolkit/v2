import type { BuildHistoryEntry } from "@pipelab/shared";
import type {
  AttentionItem,
  DeploymentRow,
  OverviewBrokenWorkflow,
  OverviewStats,
  OverviewTrend,
  OverviewWorkflow,
  WorkflowHealthRow,
} from "./dashboard-overview.types";

const DAY_MS = 24 * 60 * 60 * 1000;
export const STATS_PERIOD_DAYS = 14;
export const RECENT_RUNS_PER_WORKFLOW = 8;

const newestFirst = (a: BuildHistoryEntry, b: BuildHistoryEntry) => b.startTime - a.startTime;

const groupByWorkflow = (runs: readonly BuildHistoryEntry[]) => {
  const groups = new Map<string, BuildHistoryEntry[]>();
  for (const run of runs) {
    if (!run.workflowId) continue;
    const group = groups.get(run.workflowId);
    if (group) group.push(run);
    else groups.set(run.workflowId, [run]);
  }
  for (const group of groups.values()) group.sort(newestFirst);
  return groups;
};

/** Destination ids look like "@pipelab/plugin-steam/destination" or ".../destination/zip"; show "Steam" / "Zip". */
export const destinationLabel = (delivery: { destinationName?: string; destinationId: string }) => {
  const raw = delivery.destinationName || delivery.destinationId;
  if (!raw.startsWith("@")) return raw;
  const parts = raw.split("/").filter(Boolean);
  const last = parts.at(-1) === "destination" ? parts.at(-2) : parts.at(-1);
  const word = (last ?? raw).replace(/^plugin-/, "").replace(/[-_]+/g, " ");
  return word.charAt(0).toUpperCase() + word.slice(1);
};

const failureDetail = (run: BuildHistoryEntry): string => {
  const failedDeliveries = (run.deliveries ?? []).filter(
    (delivery) => delivery.status === "failed",
  );
  if (run.status === "completed-with-errors" && failedDeliveries.length) {
    const names = [...new Set(failedDeliveries.map(destinationLabel))];
    return names.join(", ");
  }
  // Raw step errors contain internal ids and tool output; the run page shows them.
  return "";
};

/** Workflows whose latest run needs a look, most urgent first. */
export const getAttentionItems = (
  runs: readonly BuildHistoryEntry[],
  workflows: readonly OverviewWorkflow[],
  broken: readonly OverviewBrokenWorkflow[],
): AttentionItem[] => {
  const byWorkflow = groupByWorkflow(runs);
  const items: AttentionItem[] = [];
  for (const workflow of workflows) {
    const latest = byWorkflow.get(workflow.id)?.[0];
    if (!latest) continue;
    if (latest.status !== "failed" && latest.status !== "completed-with-errors") continue;
    items.push({
      kind: latest.status === "failed" ? "failed" : "partial",
      key: latest.id,
      workflowId: workflow.id,
      workflowName: workflow.name,
      detail: failureDetail(latest),
      run: latest,
    });
  }
  const urgency = { failed: 0, partial: 1, broken: 2 } as const;
  items.sort(
    (a, b) =>
      urgency[a.kind] - urgency[b.kind] || (b.run?.startTime ?? 0) - (a.run?.startTime ?? 0),
  );
  for (const entry of broken)
    items.push({
      kind: "broken",
      key: `broken-${entry.id}`,
      workflowId: entry.id,
      workflowName: entry.id,
      detail: "",
    });
  return items;
};

const median = (values: number[]): number | undefined => {
  if (!values.length) return undefined;
  const sorted = values.toSorted((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1]! + sorted[middle]!) / 2;
};

const successRate = (runs: BuildHistoryEntry[]): number | undefined => {
  const finished = runs.filter((run) => run.status !== "running");
  if (!finished.length) return undefined;
  return (finished.filter((run) => run.status === "completed").length / finished.length) * 100;
};

const medianDuration = (runs: BuildHistoryEntry[]): number | undefined =>
  median(
    runs
      .filter((run) => run.status === "completed" && typeof run.duration === "number")
      .map((run) => run.duration as number),
  );

const trend = (current?: number, previous?: number): OverviewTrend | undefined =>
  current === undefined
    ? undefined
    : { value: current, delta: previous === undefined ? undefined : current - previous };

export const getOverviewStats = (
  runs: readonly BuildHistoryEntry[],
  now: number,
  periodDays = STATS_PERIOD_DAYS,
): OverviewStats => {
  const periodStart = now - periodDays * DAY_MS;
  const previousStart = periodStart - periodDays * DAY_MS;
  const inPeriod = runs.filter((run) => run.startTime >= periodStart && run.startTime <= now);
  const previous = runs.filter(
    (run) => run.startTime >= previousStart && run.startTime < periodStart,
  );
  const runsPerDay = Array.from({ length: periodDays }, () => 0);
  for (const run of inPeriod) {
    const index = Math.min(periodDays - 1, Math.floor((run.startTime - periodStart) / DAY_MS));
    runsPerDay[index] = (runsPerDay[index] ?? 0) + 1;
  }
  const deliveries = inPeriod.flatMap((run) => run.deliveries ?? []);
  return {
    periodDays,
    finishedRuns: inPeriod.filter((run) => run.status !== "running").length,
    successRate: trend(successRate(inPeriod), successRate(previous)),
    medianDuration: trend(medianDuration(inPeriod), medianDuration(previous)),
    runsPerDay,
    totalRuns: inPeriod.length,
    deliveries: {
      completed: deliveries.filter((delivery) => delivery.status === "completed").length,
      failed: deliveries.filter((delivery) => delivery.status === "failed").length,
    },
  };
};

export const getWorkflowHealth = (
  runs: readonly BuildHistoryEntry[],
  workflows: readonly OverviewWorkflow[],
): WorkflowHealthRow[] => {
  const byWorkflow = groupByWorkflow(runs);
  return workflows.map((workflow) => {
    const history = byWorkflow.get(workflow.id) ?? [];
    return {
      workflow,
      lastRun: history[0],
      recent: history
        .slice(0, RECENT_RUNS_PER_WORKFLOW)
        .reverse()
        .map((run) => run.status),
    };
  });
};

/** What is currently live on each destination: the latest completed delivery, and whether a newer attempt failed. */
export const getDeployments = (
  runs: readonly BuildHistoryEntry[],
  workflows: readonly OverviewWorkflow[],
): DeploymentRow[] => {
  const names = new Map(workflows.map((workflow) => [workflow.id, workflow.name]));
  const rows = new Map<string, DeploymentRow>();
  const attempts = runs
    .flatMap((run) => (run.deliveries ?? []).map((delivery) => ({ run, delivery })))
    .filter(({ run }) => run.workflowId && names.has(run.workflowId))
    .sort((a, b) => b.delivery.completedAt - a.delivery.completedAt);
  for (const { run, delivery } of attempts) {
    const key = `${run.workflowId}:${delivery.destinationId}`;
    let row = rows.get(key);
    if (!row) {
      row = {
        destinationId: delivery.destinationId,
        serviceId: delivery.serviceId,
        destinationName: destinationLabel(delivery),
        workflowId: run.workflowId!,
        workflowName: names.get(run.workflowId!)!,
        lastAttemptFailed: delivery.status === "failed",
        lastAttemptAt: delivery.completedAt,
      };
      rows.set(key, row);
    }
    if (delivery.status === "completed" && row.deployedAt === undefined) {
      row.version = run.version;
      row.deployedAt = delivery.completedAt;
      row.runId = run.id;
    }
  }
  return [...rows.values()].toSorted((a, b) => b.lastAttemptAt - a.lastAttemptAt);
};
