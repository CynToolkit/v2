import { fork } from "node:child_process";
import type { ReleaseConfig } from "@pipelab/shared";
import { CliError } from "../output";
import type { RunWorkflowCommandOptions } from "./workflows.types";

export const workflowWorkerArgument = "__workflow-worker";

export interface WorkflowWorkerRequest {
  config: ReleaseConfig;
  options: RunWorkflowCommandOptions;
}

export async function startWorkflowWorker(request: WorkflowWorkerRequest): Promise<string> {
  const entry = process.argv[1];
  if (!entry) throw new CliError("DETACH_UNAVAILABLE", "Cannot locate the CLI executable.");
  const child = fork(entry, [workflowWorkerArgument], {
    detached: true,
    stdio: ["ignore", "ignore", "ignore", "ipc"],
  });
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      child.kill();
      reject(new CliError("DETACH_TIMEOUT", "Timed out waiting for the workflow to start."));
    }, 30_000);
    const cleanup = () => {
      clearTimeout(timeout);
      child.unref();
      if (child.connected) child.disconnect();
    };
    child.once("error", (error) => {
      cleanup();
      reject(error);
    });
    child.once("exit", () => {
      cleanup();
      reject(new CliError("DETACH_FAILED", "The workflow process exited before starting."));
    });
    child.on("message", (value: unknown) => {
      if (!value || typeof value !== "object") return;
      if ("id" in value && typeof value.id === "string") {
        cleanup();
        resolve(value.id);
      } else if ("error" in value && typeof value.error === "string") {
        cleanup();
        reject(new CliError("DETACH_FAILED", value.error));
      }
    });
    child.send(request);
  });
}
