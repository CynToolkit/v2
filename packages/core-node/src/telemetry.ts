import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { isTelemetryAllowed, type TelemetryChoice } from "@pipelab/shared";

/** The settings file under a user-data folder, the same one `PipelabContext` reads. */
export const settingsFileFor = (userDataPath: string): string =>
  join(userDataPath, "config", "settings.json");

/** Reads the saved consent choice. A missing, unreadable or invalid file means "not asked yet". */
export const readTelemetryChoice = (userDataPath: string): TelemetryChoice | undefined => {
  const path = settingsFileFor(userDataPath);
  try {
    if (!existsSync(path)) return undefined;
    const parsed: unknown = JSON.parse(readFileSync(path, "utf8"));
    const choice =
      typeof parsed === "object" && parsed !== null
        ? (parsed as { telemetry?: unknown }).telemetry
        : undefined;
    return choice === "granted" || choice === "denied" ? choice : undefined;
  } catch {
    return undefined;
  }
};

/** Reads the setting fresh each call, so turning reporting off applies to the next report. */
export const isTelemetryEnabledFor = (
  userDataPath: string,
  env: Readonly<Record<string, string | undefined>> = process.env,
): boolean => isTelemetryAllowed(readTelemetryChoice(userDataPath), env);
