import { PipelabContext, BuildHistoryStorage } from "@pipelab/core-node";
import { getDefaultUserDataPath } from "../paths";
import type { BuildHistoryEntry } from "@pipelab/shared";
import { CliError, writeJson } from "../output";
import type { HistoryCommandOptions } from "./history.types";

export async function historyCommand(
  projectId: string | undefined,
  options: HistoryCommandOptions,
) {
  const userDataPath = options.userData || getDefaultUserDataPath();
  const context = new PipelabContext({ userDataPath });
  const storage = new BuildHistoryStorage(context);

  if (options.get) {
    const entry = await storage.get(options.get, projectId);
    if (entry) {
      if (options.json) writeJson(entry);
      else console.log(JSON.stringify(entry, null, 2));
    } else {
      throw new CliError(
        "RUN_NOT_FOUND",
        `Build history entry with ID "${options.get}" not found.`,
      );
    }
  } else if (projectId) {
    const entries = await storage.getByProject(projectId);
    const limit = Number(options.limit ?? 10);
    if (!Number.isSafeInteger(limit) || limit < 1)
      throw new CliError("INVALID_ARGUMENTS", "Expected a positive --limit.");
    const recentEntries = entries.slice(-limit);
    if (options.json) writeJson(recentEntries);
    else if (recentEntries.length > 0) {
      const formatted = recentEntries.map((e: BuildHistoryEntry) => ({
        ID: e.id,
        Status: e.status,
        "Start Time": new Date(e.startTime).toLocaleString(),
        Duration: e.duration ? `${(e.duration / 1000).toFixed(2)}s` : "N/A",
      }));
      console.table(formatted);
    } else {
      console.log(`No workflow history found for project "${projectId}".`);
    }
  } else {
    throw new CliError(
      "INVALID_ARGUMENTS",
      "Please provide a project ID to list its workflow history, or use the --get option with a build ID.",
    );
  }
}
