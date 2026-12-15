import type { PreflightFact, PreflightResult } from "@pipelab/shared";

/** A preflight must never hang a run: a slow answer is simply unknown. */
const PREFLIGHT_TIMEOUT_MS = 8_000;

/** `details` say what was confirmed (the account, the game); the UI and the run log show them. */
export const verified = (...details: string[]): PreflightResult =>
  details.length ? { status: "verified", details } : { status: "verified" };
export const unverifiable = (reason: string): PreflightResult => ({
  status: "unverifiable",
  reason,
});
/** Adds the chips a result shows under its message. */
export const withFacts = (result: PreflightResult, facts: PreflightFact[]): PreflightResult => ({
  ...result,
  facts,
});
export const failed = (message: string): PreflightResult => ({ status: "failed", message });

export const preflightSignal = (signal?: AbortSignal): AbortSignal =>
  signal
    ? AbortSignal.any([signal, AbortSignal.timeout(PREFLIGHT_TIMEOUT_MS)])
    : AbortSignal.timeout(PREFLIGHT_TIMEOUT_MS);
