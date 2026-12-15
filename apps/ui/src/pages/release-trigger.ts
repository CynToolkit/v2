import {
  DEFAULT_SCHEDULE_CRON,
  DEFAULT_SOURCE_SETTLE_SECONDS,
  nextScheduledRun,
  type ReleaseTriggerConfig,
} from "@pipelab/shared";

export type ReleaseTriggerKind = ReleaseTriggerConfig["kind"];

export interface ReleaseTriggerOption {
  icon: string;
  /** i18n keys. */
  label: string;
  detail: string;
}

/** Starting a build by hand is always possible, so it is shown but is not a trigger to set. */
export const MANUAL_TRIGGER_OPTION: ReleaseTriggerOption = {
  icon: "pi pi-play",
  label: "release-flow.trigger-manual",
  detail: "release-flow.trigger-manual-detail",
};

export const TRIGGER_OPTIONS: Record<ReleaseTriggerKind, ReleaseTriggerOption> = {
  schedule: {
    icon: "pi pi-clock",
    label: "release-flow.trigger-schedule",
    detail: "release-flow.trigger-schedule-detail",
  },
  "source-change": {
    icon: "pi pi-sync",
    label: "release-flow.trigger-source-change",
    detail: "release-flow.trigger-source-change-detail",
  },
  "new-version": {
    icon: "pi pi-tag",
    label: "release-flow.trigger-new-version",
    detail: "release-flow.trigger-new-version-detail",
  },
};

const KIND_ORDER: ReleaseTriggerKind[] = ["schedule", "source-change", "new-version"];

/**
 * The kinds that can still be added. Several schedules make sense (a weekday build and a weekend
 * one); watching the source twice does not.
 */
export const addableKinds = (existing: readonly ReleaseTriggerConfig[]): ReleaseTriggerKind[] =>
  KIND_ORDER.filter(
    (kind) => kind === "schedule" || !existing.some((trigger) => trigger.kind === kind),
  );

/** Whether there is anything to set on a trigger of this kind, so editing it is worth offering. */
export const triggerHasOptions = (kind: ReleaseTriggerKind): boolean => kind !== "new-version";

/** Ready-made schedules, so nobody has to remember the cron syntax for the usual ones. */
export const SCHEDULE_PRESETS = [
  { label: "release-flow.trigger-preset-quarter", cron: "*/15 * * * *" },
  { label: "release-flow.trigger-preset-hourly", cron: "0 * * * *" },
  { label: "release-flow.trigger-preset-daily", cron: DEFAULT_SCHEDULE_CRON },
  { label: "release-flow.trigger-preset-weekly", cron: "0 9 * * 1" },
] as const;

/** A new trigger of this kind, with the values a user would start from. */
export const defaultTrigger = (kind: ReleaseTriggerKind): ReleaseTriggerConfig => {
  if (kind === "schedule") return { kind, cron: DEFAULT_SCHEDULE_CRON };
  if (kind === "source-change") return { kind, settleSeconds: DEFAULT_SOURCE_SETTLE_SECONDS };
  return { kind };
};

/** The next times a cron schedule fires, or nothing when the expression is not usable. */
export const upcomingRuns = (cron: string, count: number, from = new Date()): Date[] => {
  const runs: Date[] = [];
  let cursor = from;
  while (runs.length < count) {
    const next = nextScheduledRun({ kind: "schedule", cron }, cursor);
    if (!next) break;
    runs.push(next);
    cursor = next;
  }
  return runs;
};

export interface TriggerSummary {
  icon: string;
  /** i18n keys. */
  label: string;
  detail: string;
  params: Record<string, string | number>;
}

/** What a trigger's card says. */
export const triggerSummary = (trigger: ReleaseTriggerConfig): TriggerSummary => {
  const option = TRIGGER_OPTIONS[trigger.kind];
  if (trigger.kind === "schedule")
    return {
      ...option,
      detail: "release-flow.trigger-summary-schedule",
      params: { cron: trigger.cron },
    };
  if (trigger.kind === "source-change")
    return {
      ...option,
      detail: "release-flow.trigger-summary-source-change",
      params: { seconds: trigger.settleSeconds ?? DEFAULT_SOURCE_SETTLE_SECONDS },
    };
  return { ...option, params: {} };
};
