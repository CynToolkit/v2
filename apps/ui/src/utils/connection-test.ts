import type { ConnectionTestProgress, PreflightResult } from "@pipelab/shared";
import type {
  ConnectionSaveDecisionSave,
  ConnectionSaveDecisionTest,
  ConnectionSaveDecisionBlock,
  DecideConnectionSaveInput,
} from "./connection-test.types";

export interface TestedConnection {
  /** Fingerprint of the values the result was obtained for. */
  fingerprint: string;
  result: PreflightResult;
}

export type ConnectionSaveDecision =
  | ConnectionSaveDecisionSave
  | ConnectionSaveDecisionTest
  | ConnectionSaveDecisionBlock;

export { connectionTestFingerprint } from "@pipelab/shared";

/**
 * Only a rejected credential blocks saving. Unverifiable (offline, timeout,
 * unsupported) saves, and untestable types save without a test.
 */
export const decideConnectionSave = (input: DecideConnectionSaveInput): ConnectionSaveDecision => {
  if (!input.testable) return { action: "save" };
  if (!input.tested || input.tested.fingerprint !== input.fingerprint) return { action: "test" };
  const { result } = input.tested;
  return result.status === "failed"
    ? { action: "block", message: result.message }
    : { action: "save" };
};

/** The result to show for the current values, or nothing once they changed. */
export const currentConnectionTest = (
  fingerprint: string,
  tested?: TestedConnection,
): PreflightResult | undefined =>
  tested && tested.fingerprint === fingerprint ? tested.result : undefined;

export const connectionTestMessage = (result: PreflightResult): string =>
  result.status === "verified"
    ? "Connection verified"
    : result.status === "failed"
      ? result.message
      : result.reason;

/** The tooltip on a connection's status: why it failed, or what a verified test confirmed, one line each. */
export const connectionTestSummary = (result: PreflightResult): string =>
  result.status === "verified" ? (result.details?.join("\n") ?? "") : connectionTestMessage(result);

/** What a running test has reported: the latest percent and one line per action, newest last. */
export interface ConnectionTestProgressState {
  percent?: number;
  lines: Array<{ message: string; text: string }>;
}

const PROGRESS_LINE_LIMIT = 8;

/** Folds one report in. Repeated reports of the same action (a download) update its line. */
export const addConnectionTestProgress = (
  state: ConnectionTestProgressState | undefined,
  { message, percent }: ConnectionTestProgress,
): ConnectionTestProgressState => {
  const text = percent === undefined ? message : `${message} (${Math.round(percent)}%)`;
  const lines = [...(state?.lines ?? [])];
  if (lines.at(-1)?.message === message) lines[lines.length - 1] = { message, text };
  else lines.push({ message, text });
  return { percent, lines: lines.slice(-PROGRESS_LINE_LIMIT) };
};

/** The Test button's label while it runs: "Test", or "Test 42%" when a percent is known. */
export const connectionTestButtonLabel = (
  label: string,
  state: ConnectionTestProgressState | undefined,
): string => (state?.percent === undefined ? label : `${label} ${Math.round(state.percent)}%`);

/** The details shown on hover while a test runs, one action per line. */
export const connectionTestProgressDetails = (
  state: ConnectionTestProgressState | undefined,
): string => state?.lines.map((line) => line.text).join("\n") ?? "";
