import { PipelabContext, BuildHistoryStorage } from "@pipelab/core-node";
import { CliError, writeJson } from "../output";
import { ink, printTable } from "../terminal";
import { getDefaultUserDataPath } from "../paths";

import type { UserDataOptions } from "./options.types";
import type { ForcedUserDataOptions } from "./options.types";

function formatBytes(bytes: number, decimals = 2) {
  if (bytes === 0) return "0 Bytes";
  const k = 1024;
  const dm = decimals < 0 ? 0 : decimals;
  const sizes = ["Bytes", "KB", "MB", "GB", "TB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(dm)) + " " + sizes[i];
}

export async function usageCommand(options: UserDataOptions) {
  const userDataPath = options.userData || getDefaultUserDataPath();
  const context = new PipelabContext({ userDataPath });
  const storage = new BuildHistoryStorage(context);

  const info = await storage.getStorageInfo();

  if (options.json) return writeJson(info);
  console.log(ink("Build history storage", "bold"));
  printTable(
    ["METRIC", "VALUE"],
    [
      ["Run records", String(info.totalEntries)],
      ["Workflow history files", String(info.numberOfProjects)],
      ["Total size", formatBytes(info.totalSize)],
      ["Oldest entry", info.oldestEntry ? new Date(info.oldestEntry).toISOString() : "—"],
      ["Newest entry", info.newestEntry ? new Date(info.newestEntry).toISOString() : "—"],
      ["User data", info.userDataPath],
      ["History path", context.getBuildHistoryPath()],
    ],
  );
}

export async function purgeCommand(projectId: string | undefined, options: ForcedUserDataOptions) {
  if (!options.force) {
    throw new CliError(
      "CONFIRMATION_REQUIRED",
      "This is a destructive operation. Please use the --force flag to confirm you want to purge the history.",
    );
  }

  const userDataPath = options.userData || getDefaultUserDataPath();
  const context = new PipelabContext({ userDataPath });
  const storage = new BuildHistoryStorage(context);

  if (projectId) {
    await storage.clearByProject(projectId);
    if (!options.json)
      console.log(ink(`Successfully purged workflow history for project ${projectId}.`, "green"));
  } else {
    await storage.clear();
    if (!options.json) console.log(ink("Successfully purged all build history.", "green"));
  }
  if (options.json) writeJson({ projectId: projectId ?? null, purged: true });
}
