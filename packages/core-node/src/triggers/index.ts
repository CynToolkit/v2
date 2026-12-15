import { useLogger } from "@pipelab/shared";
import type { PipelabContext } from "../context";
import { TriggerScheduler } from "./trigger-scheduler";
import {
  lastBuiltVersion,
  listSavedWorkflows,
  readSourceVersion,
  runTriggeredWorkflow,
  watchWorkflowSource,
} from "./triggered-run";

/** Starts the builds that workflows ask for by schedule or by source change. */
export const startTriggerScheduler = (context: PipelabContext) => {
  const { logger } = useLogger();
  const log = (message: string) => logger().info(`[triggers] ${message}`);
  const scheduler = new TriggerScheduler({
    listWorkflows: () =>
      listSavedWorkflows(context, (id, error) =>
        log(`workflow '${id}' was skipped: ${error instanceof Error ? error.message : error}`),
      ),
    runWorkflow: (config, reason) => runTriggeredWorkflow(context, config, reason),
    watchSource: (config, onChange) =>
      watchWorkflowSource(config, onChange, (error) =>
        log(`watching '${config.name}' failed: ${error.message}`),
      ),
    readSourceVersion,
    lastBuiltVersion: (config) => lastBuiltVersion(context, config),
    log,
  });
  scheduler.start();
  return scheduler;
};

export { TriggerScheduler } from "./trigger-scheduler";
export type { TriggerSchedulerDeps, TriggerReason } from "./trigger-scheduler";
