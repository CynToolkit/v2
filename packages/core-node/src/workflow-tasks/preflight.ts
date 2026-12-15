import { createPercentMilestones } from "@pipelab/plugin-core";
import type { WorkflowTask } from "@pipelab/workflow-runtime";
import type { ProviderServices } from "../workflow-tasks";
import {
  PreflightFailedError,
  runPreflights,
  type PreflightHooks,
  type PreflightOutcome,
  type PreflightScope,
} from "../release/preflight";
import type { RunPreflightsInput } from "../release/preflight.types";

export interface PreflightTaskOptions {
  scope: PreflightScope;
  run: Pick<RunPreflightsInput, "valueResolver" | "services">;
  /** Receives every outcome, whether or not the step then fails. */
  onOutcomes: (outcomes: PreflightOutcome[]) => void;
  /** Called with each connection's result, to remember it beyond this run. */
  onConnectionTested?: NonNullable<PreflightHooks["connectionTested"]>;
}

/**
 * The run's first step. Every connection and destination check is one of its phases, so the run
 * view shows each as it starts, passes, is skipped or fails. A failed check fails the step, and
 * every other step then waits on it and is skipped: nothing is built or uploaded.
 */
export const createPreflightTask =
  ({
    scope,
    run,
    onOutcomes,
    onConnectionTested,
  }: PreflightTaskOptions): WorkflowTask<ProviderServices> =>
  async (context) => {
    const phases = context.withPhases(context.step.phases ?? []);
    const titles = new Map((context.step.phases ?? []).map((phase) => [phase.id, phase.title]));
    // The step's percentage is how many checks are done, so it only moves forward. A check's own
    // percentage (a download) goes in the message, as checks can run together and each starts at 0.
    let finished = 0;
    const total = Math.max(titles.size, 1);
    const publish = (message?: string) =>
      context.reportProgress({ message, percent: Math.round((finished / total) * 100) });
    publish("Running checks");
    const outcomes = await runPreflights({
      ...scope,
      ...run,
      signal: context.signal,
      hooks: {
        connectionTested: onConnectionTested,
        track: async (phaseId, work) => {
          let result: Awaited<ReturnType<typeof work>>;
          let lastMessage = "";
          let isMilestone = createPercentMilestones();
          const title = titles.get(phaseId) ?? phaseId;
          context.log(`${title}: checking`);
          try {
            await phases.phase(phaseId, async (tools) => {
              result = await work(({ message, percent }) => {
                // The step has one progress, so the check names itself in it. Checks can run
                // together: the latest report is the one shown.
                publish(
                  percent === undefined
                    ? `${title}: ${message}`
                    : `${title}: ${message} (${Math.round(percent)}%)`,
                );
                // A download reports many times; the log keeps its line and each tenth.
                if (message !== lastMessage) {
                  lastMessage = message;
                  isMilestone = createPercentMilestones();
                  if (percent !== undefined) isMilestone(percent);
                } else if (percent === undefined || !isMilestone(percent)) return;
                context.log(
                  percent === undefined ? message : `${message} (${Math.round(percent)}%)`,
                );
              });
              if (!result) return tools.success("Nothing more to check.");
              const logFacts = () => {
                for (const fact of result?.facts ?? [])
                  context.log(`  ${fact.label}: ${fact.value}`);
              };
              if (result.status === "failed") {
                context.logger.error(`${title}: failed`);
                for (const line of result.message.split("\n")) context.logger.error(`  ${line}`);
                logFacts();
                return tools.fail(result.message);
              }
              if (result.status === "unverifiable") {
                context.logger.warn(`${title}: not verified`);
                context.logger.warn(`  ${result.reason}`);
                logFacts();
                return tools.success(`Not verified: ${result.reason}`);
              }
              context.log(`${title}: verified`);
              for (const detail of result.details ?? []) context.log(`  ${detail}`);
              logFacts();
              // One line per detail: the run view shows them as they are.
              return tools.success(
                result.details?.length ? result.details.join("\n") : "Verified.",
              );
            });
          } catch (error) {
            if (context.signal.aborted) throw error;
            // The failed phase is already reported; the outcome is returned below.
          } finally {
            finished += 1;
            publish("Running checks");
          }
          return result;
        },
        skipped: (phaseId, reason) => {
          context.log(`${titles.get(phaseId) ?? phaseId}: skipped (${reason})`);
          return phases
            .phase(phaseId, (tools) => tools.skip(reason))
            .finally(() => {
              finished += 1;
              publish("Running checks");
            });
        },
      },
    });
    onOutcomes(outcomes);
    if (outcomes.some(({ result }) => result.status === "failed")) {
      throw new PreflightFailedError(outcomes);
    }
  };
