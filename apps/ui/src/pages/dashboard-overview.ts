import type { DashboardRun } from "@pipelab/shared";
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
const STATS_PERIOD_DAYS = 14;
const RECENT_RUNS_PER_WORKFLOW = 8;

const newestFirst = (a: DashboardRun, b: DashboardRun) => b.startTime - a.startTime;

const groupByWorkflow = (runs: readonly DashboardRun[]) => {
  const groups = new Map<string, DashboardRun[]>();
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
const destinationLabel = (delivery: { destinationName?: string; destinationId: string }) => {
  const raw = delivery.destinationName || delivery.destinationId;
  if (!raw.startsWith("@")) return raw;
  const parts = raw.split("/").filter(Boolean);
  const last = parts.at(-1) === "destination" ? parts.at(-2) : parts.at(-1);
  const word = (last ?? raw).replace(/^plugin-/, "").replace(/[-_]+/g, " ");
  return word.charAt(0).toUpperCase() + word.slice(1);
};

const failureDetail = (run: DashboardRun): string => {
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
  runs: readonly DashboardRun[],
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

const successRate = (runs: DashboardRun[]): number | undefined => {
  const finished = runs.filter((run) => run.status !== "running");
  if (!finished.length) return undefined;
  return (finished.filter((run) => run.status === "completed").length / finished.length) * 100;
};

const medianDuration = (runs: DashboardRun[]): number | undefined =>
  median(
    runs
      .filter((run) => run.status === "completed" && typeof run.duration === "number")
      .map((run) => run.duration as number),
  );

const trend = (current?: number, previous?: number): OverviewTrend | undefined =>
  current === undefined
    ? undefined
    : { value: current, delta: previous === undefined ? undefined : current - previous };

/** The dashboard's chart shows at most this many bars, so a long period groups several days per bar. */
const MAX_BARS = 30;

/** `"all"` covers every recorded run, from the first one to now, with nothing to compare against. */
export type OverviewPeriod = number | "all";

export const getOverviewStats = (
  runs: readonly DashboardRun[],
  now: number,
  period: OverviewPeriod = STATS_PERIOD_DAYS,
): OverviewStats => {
  const earliest = runs.reduce((min, run) => Math.min(min, run.startTime), now);
  const periodDays =
    period === "all" ? Math.max(1, Math.ceil((now - earliest) / DAY_MS)) : Math.max(1, period);
  const periodStart =
    period === "all" ? Math.min(earliest, now - DAY_MS) : now - periodDays * DAY_MS;
  const previousStart = periodStart - periodDays * DAY_MS;
  const inPeriod = runs.filter((run) => run.startTime >= periodStart && run.startTime <= now);
  const previous =
    period === "all"
      ? []
      : runs.filter((run) => run.startTime >= previousStart && run.startTime < periodStart);
  const bucketDays = Math.ceil(periodDays / MAX_BARS);
  const bars = Math.ceil(periodDays / bucketDays);
  const runsPerBar = Array.from({ length: bars }, () => 0);
  for (const run of inPeriod) {
    const index = Math.min(
      bars - 1,
      Math.floor((run.startTime - periodStart) / (bucketDays * DAY_MS)),
    );
    runsPerBar[index] = (runsPerBar[index] ?? 0) + 1;
  }
  const deliveries = inPeriod.flatMap((run) => run.deliveries ?? []);
  return {
    periodDays,
    allTime: period === "all",
    bucketDays,
    finishedRuns: inPeriod.filter((run) => run.status !== "running").length,
    successRate: trend(successRate(inPeriod), successRate(previous)),
    medianDuration: trend(medianDuration(inPeriod), medianDuration(previous)),
    runsPerDay: runsPerBar,
    totalRuns: inPeriod.length,
    deliveries: {
      completed: deliveries.filter((delivery) => delivery.status === "completed").length,
      failed: deliveries.filter((delivery) => delivery.status === "failed").length,
    },
  };
};

export const getWorkflowHealth = (
  runs: readonly DashboardRun[],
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
  runs: readonly DashboardRun[],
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
