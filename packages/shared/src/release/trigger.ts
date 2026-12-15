import { nextCronRun, parseCron, shortestCronGapMinutes } from "./cron";
import type { ReleaseScheduleTrigger, ValidationIssue } from "./types";

/** A build every few seconds would never finish; this is the shortest wait between two scheduled builds. */
export const MIN_SCHEDULE_INTERVAL_MINUTES = 5;
export const DEFAULT_SCHEDULE_CRON = "0 3 * * *";
export const DEFAULT_SOURCE_SETTLE_SECONDS = 30;
export const MIN_SOURCE_SETTLE_SECONDS = 5;
export const MAX_SOURCE_SETTLE_SECONDS = 3600;
/**
 * How often the version is read when no change was seen: a safety net for sources that cannot be
 * watched (network drives) and for a bump made while Pipelab was closed.
 */
export const VERSION_RECHECK_MINUTES = 60;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const invalid = (message: string, path = "triggers"): ValidationIssue => ({
  code: "release.trigger.invalid",
  message,
  severity: "error",
  path,
});

const wholeNumberBetween = (value: unknown, min: number, max = Number.POSITIVE_INFINITY) =>
  typeof value === "number" && Number.isInteger(value) && value >= min && value <= max;

/** Why a cron expression cannot be a schedule, or nothing when it can. */
export const cronProblem = (expression: unknown): string | undefined => {
  if (typeof expression !== "string") return "cron must be a text of five fields.";
  const schedule = parseCron(expression);
  if (!schedule)
    return "cron must have five fields: minute, hour, day of month, month, day of week.";
  if (shortestCronGapMinutes(schedule) < MIN_SCHEDULE_INTERVAL_MINUTES)
    return `cron must leave at least ${MIN_SCHEDULE_INTERVAL_MINUTES} minutes between two builds.`;
  return undefined;
};

const validateTrigger = (trigger: unknown, path: string): ValidationIssue[] => {
  if (!isRecord(trigger)) return [invalid("A trigger must be an object.", path)];
  if (trigger.kind === "source-change") {
    const settle = trigger.settleSeconds;
    return settle === undefined ||
      wholeNumberBetween(settle, MIN_SOURCE_SETTLE_SECONDS, MAX_SOURCE_SETTLE_SECONDS)
      ? []
      : [
          invalid(
            `settleSeconds must be a whole number from ${MIN_SOURCE_SETTLE_SECONDS} to ${MAX_SOURCE_SETTLE_SECONDS}.`,
            path,
          ),
        ];
  }
  if (trigger.kind === "new-version") return [];
  if (trigger.kind !== "schedule") return [invalid("The trigger kind is not supported.", path)];
  const problem = cronProblem(trigger.cron);
  return problem ? [invalid(problem, path)] : [];
};

/** Triggers are alternatives: a build starts when any of them fires. Several schedules are fine. */
export const validateReleaseTriggers = (triggers: unknown): ValidationIssue[] => {
  if (triggers === undefined) return [];
  if (!Array.isArray(triggers)) return [invalid("triggers must be an array.")];
  const issues = triggers.flatMap((trigger, index) =>
    validateTrigger(trigger, `triggers.${index}`),
  );
  for (const kind of ["source-change", "new-version"])
    if (triggers.filter((trigger) => isRecord(trigger) && trigger.kind === kind).length > 1)
      issues.push(invalid(`Only one '${kind}' trigger is allowed.`));
  return issues;
};

/** The first moment after `from` when a schedule fires, in the machine's time zone. */
export const nextScheduledRun = (trigger: ReleaseScheduleTrigger, from: Date): Date | undefined => {
  const schedule = parseCron(trigger.cron);
  return schedule ? nextCronRun(schedule, from) : undefined;
};
