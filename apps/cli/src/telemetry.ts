import { existsSync, readFileSync } from "node:fs";
import * as prompts from "@clack/prompts";
import {
  PipelabContext,
  readTelemetryChoice,
  settingsFileFor,
  setupSettingsConfigFile,
} from "@pipelab/core-node";
import { isTelemetryDisabledByEnv } from "@pipelab/shared";

/**
 * Properties sent with the `command_executed` telemetry event.
 *
 * Only the command name is reported. Positional arguments and option values can
 * carry user data such as connection override values, so they are never sent.
 */
export const buildCommandTelemetry = (command: { name(): string }) => ({
  command: command.name(),
});

export interface TelemetryConsentContext {
  userDataPath: string;
  env: Readonly<Record<string, string | undefined>>;
  /** False for machine-readable output, `--no-prompt` and anything without a terminal. */
  interactive: boolean;
}

/** An unreadable settings file is left alone: saving an answer would reset the other settings. */
const hasUnreadableSettings = (userDataPath: string): boolean => {
  const path = settingsFileFor(userDataPath);
  if (!existsSync(path)) return false;
  try {
    JSON.parse(readFileSync(path, "utf8"));
    return false;
  } catch {
    return true;
  }
};

/** Ask only a person who has not answered yet, here or in Desktop, and whom no variable answers for. */
export const shouldAskTelemetryConsent = ({
  userDataPath,
  env,
  interactive,
}: TelemetryConsentContext): boolean =>
  interactive &&
  !env.CI &&
  !env.PIPELAB_TELEMETRY?.trim() &&
  !isTelemetryDisabledByEnv(env) &&
  readTelemetryChoice(userDataPath) === undefined &&
  !hasUnreadableSettings(userDataPath);

/**
 * Asks once and saves the answer in the settings Desktop reads. Returns `false` when the user
 * cancels, in which case nothing is saved.
 */
export const askTelemetryConsent = async (userDataPath: string): Promise<boolean> => {
  prompts.log.info(
    "Pipelab can send anonymous usage and crash reports. The command line sends the command name only,\n" +
      "never arguments. Your answer also applies to Pipelab Desktop on this machine.\n" +
      "Details: https://docs.pipelab.app/guide/privacy",
  );
  const allowed = await prompts.confirm({
    message: "Allow anonymous reports?",
    initialValue: false,
  });
  if (prompts.isCancel(allowed)) return false;

  try {
    const settings = await setupSettingsConfigFile(new PipelabContext({ userDataPath }));
    await settings.setConfig({
      ...(await settings.getConfig()),
      telemetry: allowed ? "granted" : "denied",
    });
  } catch {
    // The command still runs. Without a saved "granted", nothing is sent.
    prompts.log.warn("Your answer could not be saved.");
  }
  return true;
};
