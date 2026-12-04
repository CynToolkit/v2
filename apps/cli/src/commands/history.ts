import { PipelabContext, BuildHistoryStorage } from "@pipelab/core-node";
import { getDefaultUserDataPath } from "../paths";
import { CliError, writeJson } from "../output";
import { formatElapsed, ink, printTable, statusLabel } from "../terminal";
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
      printTable(
        ["STATUS", "RUN ID", "STARTED (UTC)", "DURATION"],
        recentEntries.map((entry) => [
          statusLabel(entry.status),
          ink(entry.id, "dim"),
          new Date(entry.startTime).toISOString().replace("T", " ").slice(0, 19),
          entry.duration === undefined ? "—" : formatElapsed(entry.duration),
        ]),
      );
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
