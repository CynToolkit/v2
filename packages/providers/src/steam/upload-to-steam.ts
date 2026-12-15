import { stringInput } from "@pipelab/shared";
import { dirname, join, resolve, win32 as win32Path } from "node:path";
import { mkdir, writeFile } from "node:fs/promises";
import {
  createPercentMilestones,
  ExternalCommandError,
  runWithLiveLogs,
} from "@pipelab/plugin-core";
import type { PipelabContext } from "@pipelab/plugin-core";
import type { WorkflowTask, WorkflowTaskContext } from "@pipelab/workflow-runtime";
import { ensureSteamCmd } from "./ensure";
import { readSteamCmdOutput } from "./steamcmd-output";
import type { StreamLogSubprocess } from "./upload-to-steam.types";

export const WORKFLOW_TASK_ID = "@pipelab/plugin-steam/steam-upload";

// SteamCMD keeps its login and state in one folder, and two of them running at once on it clash.
// Uploads of one SteamCMD install therefore take turns, even when their steps run in parallel.
const steamCmdQueues = new Map<string, Promise<unknown>>();
export const runSteamCmdExclusively = async <TResult>(
  steamcmdPath: string,
  work: () => Promise<TResult>,
  /** Called right away when another upload holds the install, before this one waits for it. */
  onWaiting?: () => void,
): Promise<TResult> => {
  const previous = steamCmdQueues.get(steamcmdPath) ?? Promise.resolve();
  if (steamCmdQueues.has(steamcmdPath)) onWaiting?.();
  const turn = previous.then(work, work);
  const tail = turn.catch((): void => undefined);
  steamCmdQueues.set(steamcmdPath, tail);
  try {
    return await turn;
  } finally {
    if (steamCmdQueues.get(steamcmdPath) === tail) steamCmdQueues.delete(steamcmdPath);
  }
};

/** A folder name for one step: its ID holds slashes and other characters a path should not. */
export const steamStepDirectoryName = (stepId: string): string =>
  stepId.replace(/[^A-Za-z0-9._-]+/g, "_");

export const createSteamLoginArgs = (username: string): string[] => [
  "+@ShutdownOnFailedCommand",
  "1",
  "+@NoPromptForPassword",
  "1",
  "+login",
  username,
  "+quit",
];

export const createSteamUploadArgs = (username: string, appBuildPath: string): string[] => [
  "+@ShutdownOnFailedCommand",
  "1",
  "+@NoPromptForPassword",
  "1",
  "+login",
  username,
  "+run_app_build",
  appBuildPath,
  "+quit",
];

const quotePosix = (value: string) => `'${value.replace(/'/g, `'"'"'`)}'`;

export const createSteamManualLoginCommand = (
  steamcmdPath: string,
  username: string,
  platform: NodeJS.Platform = process.platform,
): string => {
  const pathApi = platform === "win32" ? win32Path : { resolve, dirname };
  const absolutePath = pathApi.resolve(steamcmdPath);
  const workingDirectory = pathApi.dirname(absolutePath);

  if (platform === "win32") {
    const quotePowerShell = (value: string) => `'${value.replace(/'/g, "''")}'`;
    return `Set-Location -LiteralPath ${quotePowerShell(workingDirectory)}; & ${quotePowerShell(absolutePath)} '+login' ${quotePowerShell(username)} '+quit'`;
  }

  return `cd ${quotePosix(workingDirectory)} && ${quotePosix(absolutePath)} +login ${quotePosix(username)} +quit`;
};

const vdfValue = (value: string) =>
  value
    .replace(/\\/g, "\\\\")
    .replace(/"/g, '\\"')
    .replace(/[\r\n]/g, " ");

export interface SteamTaskServices {
  context: PipelabContext;
}

export const createSteamUploadTask =
  <TServices extends SteamTaskServices>(services: TServices): WorkflowTask<TServices> =>
  async (taskContext: WorkflowTaskContext<TServices>) => {
    const { context } = services;
    const { log, inputs, workspace, signal, connectionValues, reportProgress } = taskContext;
    const folder = resolve(stringInput(inputs, "folder"));
    const appId = stringInput(inputs, "appId");
    const depotId = stringInput(inputs, "depotId");
    const accountConnectionId = String(inputs.accountConnectionId || "").trim();
    if (!accountConnectionId) throw new Error("A Steam account connection is required");
    const boundConnectionValues = connectionValues[accountConnectionId];
    if (!boundConnectionValues)
      throw new Error(
        `Steam account Connection '${accountConnectionId}' was not resolved for this run.`,
      );
    const username = String(boundConnectionValues.username || "").trim();
    if (!username) throw new Error("Steam account connection has no username");
    const description = stringInput(inputs, "description");

    if (!/^\d+$/.test(appId) || !/^\d+$/.test(depotId))
      throw new Error("Steam App ID and Depot ID must contain only digits");

    const steamcmdPath = await ensureSteamCmd(context, log, signal, reportProgress);
    // One folder per step: steps that run together must not overwrite each other's build scripts.
    const steamDir = join(workspace.root, "steam", steamStepDirectoryName(taskContext.step.id));
    const buildOutput = join(steamDir, "output");
    const appBuildPath = join(steamDir, "app_build.vdf");
    const depotBuildPath = join(steamDir, `depot_build_${depotId}.vdf`);
    const depotBuildName = `depot_build_${depotId}.vdf`;

    await mkdir(steamDir, { recursive: true });
    await mkdir(buildOutput, { recursive: true });
    await writeFile(
      appBuildPath,
      `"AppBuild"
{
  "AppID" "${vdfValue(appId)}"
  "Desc" "${vdfValue(description)}"
  "ContentRoot" "${vdfValue(folder)}"
  "BuildOutput" "${vdfValue(resolve(buildOutput))}"
  "Depots"
  {
    "${vdfValue(depotId)}" "${depotBuildName}"
  }
}
`,
      { encoding: "utf8", signal },
    );
    await writeFile(
      depotBuildPath,
      `"DepotBuild"
{
  "DepotID" "${vdfValue(depotId)}"
  "FileMapping"
  {
    "LocalPath" "*"
    "DepotPath" "."
    "Recursive" "1"
  }
}
`,
      { encoding: "utf8", signal },
    );

    const outputs = { "script-path": appBuildPath, "output-folder": buildOutput };

    let authPrompt = false;
    let accessDenied = false;
    let invalidParameter = false;
    let uploadPass = 0;
    let isUploadMilestone = createPercentMilestones();
    const streamLog = (data: string, subprocess?: StreamLogSubprocess) => {
      const lower = data.toLowerCase();
      if (lower.includes("access denied")) accessDenied = true;
      if (lower.includes("failed to initialize build on server (invalid parameter)"))
        invalidParameter = true;
      if (
        [
          "cached credentials not found",
          "steam guard",
          "two-factor",
          "password:",
          "login failure",
          "account login denied",
          "failed to login",
        ].some((text) => lower.includes(text))
      ) {
        authPrompt = true;
        subprocess?.kill();
      }
      const output = readSteamCmdOutput(data);
      for (const line of output.lines) log("[steamcmd]", line);
      if (output.startsUploadPass) {
        uploadPass += 1;
        isUploadMilestone = createPercentMilestones();
      }
      if (output.percent !== undefined) {
        // SteamCMD uploads in several passes, each counting from 0% again, and how many there
        // are is unknown. The first pass fills the step's percentage; a later one would make it
        // go backwards, so it is named in the message with its own percentage instead.
        const message =
          uploadPass > 1 ? `Uploading to Steam (pass ${uploadPass})` : "Uploading to Steam";
        if (uploadPass > 1) reportProgress({ message: `${message}, ${output.percent}%` });
        else reportProgress({ message, percent: output.percent });
        if (isUploadMilestone(output.percent)) log(`${message}: ${output.percent}%`);
      }
    };

    const workingDirectory = dirname(steamcmdPath);
    const manualLoginCommand = createSteamManualLoginCommand(steamcmdPath, username);
    const runSteamCommand = (args: string[]) =>
      runWithLiveLogs(
        steamcmdPath,
        args,
        { cwd: workingDirectory, shell: false },
        log,
        {
          onStdout: (data, subprocess) => streamLog(data, subprocess),
          onStderr: (data, subprocess) => streamLog(data, subprocess),
        },
        signal,
      );

    const waitingMessage = "Waiting for another Steam upload to finish";
    await runSteamCmdExclusively(
      steamcmdPath,
      async () => {
        reportProgress({ message: "Logging in to Steam" });
        try {
          authPrompt = false;
          await runSteamCommand(createSteamLoginArgs(username));
          if (authPrompt) throw new Error("SteamCMD requires an interactive login");
        } catch (error) {
          if (signal.aborted || (error instanceof Error && error.name === "AbortError"))
            throw error;
          const reason = error instanceof Error ? error.message : String(error);
          throw new Error(
            `SteamCMD could not reuse the saved login for ${username}. Run this command in a terminal to authenticate the same SteamCMD installation, then retry:\n\n${manualLoginCommand}\n\n${reason}`,
            { cause: error },
          );
        }

        reportProgress({ message: "Uploading to Steam" });
        try {
          authPrompt = false;
          await runSteamCommand(createSteamUploadArgs(username, appBuildPath));
          if (authPrompt) throw new Error("SteamCMD requires an interactive login");
        } catch (error) {
          if (signal.aborted || (error instanceof Error && error.name === "AbortError"))
            throw error;
          if (authPrompt) {
            const reason = error instanceof Error ? error.message : String(error);
            throw new Error(
              `SteamCMD lost the saved login for ${username}. Run this command in a terminal to authenticate the same SteamCMD installation, then retry:\n\n${manualLoginCommand}\n\n${reason}`,
              { cause: error },
            );
          }
          if (accessDenied)
            throw new Error(
              `Steam refused the build of depot ${depotId} for app ${appId} (Access Denied). In Steamworks, the account '${username}' needs the permissions to edit the app and publish its changes, and depot ${depotId} must belong to app ${appId}.`,
              { cause: error },
            );
          if (invalidParameter)
            throw new Error(
              `Steam rejected the build (Invalid Parameter): depot ${depotId} is not a depot of app ${appId}, or the app ID is wrong. Check the App ID and Depot ID of this deployment.`,
              { cause: error },
            );
          if (error instanceof ExternalCommandError && error.code === 6)
            throw new Error(
              `Steam upload failed: depot ${depotId} could not connect to the content server`,
              { cause: error },
            );
          const message = error instanceof Error ? error.message : String(error);
          throw new Error(`SteamCMD upload failed: ${message}`, { cause: error });
        }
      },
      () => {
        log(waitingMessage);
        reportProgress({ message: waitingMessage });
      },
    );

    log("Done uploading");
    return { ...outputs, status: "success" };
  };
