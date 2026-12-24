import type { TelemetryChoice } from "./config.schema";

const FALSE_VALUES = new Set(["0", "false", "off", "no"]);
const TRUE_VALUES = new Set(["1", "true", "on", "yes"]);

/** True when the environment switches reporting off, whatever was chosen in the settings. */
export const isTelemetryDisabledByEnv = (
  env: Readonly<Record<string, string | undefined>>,
): boolean => {
  const doNotTrack = env.DO_NOT_TRACK?.trim().toLowerCase();
  if (doNotTrack && TRUE_VALUES.has(doNotTrack)) return true;

  const override = env.PIPELAB_TELEMETRY?.trim().toLowerCase();
  return !!override && FALSE_VALUES.has(override);
};

/**
 * Decides whether anonymous usage and crash reports may be sent.
 *
 * Reporting is opt-in: it needs an explicit "granted" in the settings (or `PIPELAB_TELEMETRY=1`
 * for hosts with no settings screen, such as CI). `DO_NOT_TRACK=1` and `PIPELAB_TELEMETRY=0`
 * always win, whatever was chosen in the settings.
 */
export const isTelemetryAllowed = (
  choice: TelemetryChoice | undefined,
  env: Readonly<Record<string, string | undefined>>,
): boolean => {
  if (isTelemetryDisabledByEnv(env)) return false;

  const override = env.PIPELAB_TELEMETRY?.trim().toLowerCase();
  if (override && TRUE_VALUES.has(override)) return true;

  return choice === "granted";
};
