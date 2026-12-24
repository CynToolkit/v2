import posthog from "posthog-js";
import type { PostHogConfig } from "posthog-js";
import type { TelemetryChoice } from "@pipelab/shared";

/**
 * Usage reporting is opt-in. Nothing is initialised (so nothing is stored on the device or sent)
 * until the settings say "granted"; turning it off again stops capture and forgets the visitor.
 */

const API_HOST = "https://eu.i.posthog.com";

/** The PostHog project key baked into this build, or `undefined` when the build has none. */
export const getTelemetryApiKey = (): string | undefined => {
  const key = process.env.POSTHOG_API_KEY;
  return key && key !== "${POSTHOG_API_KEY}" ? key : undefined;
};

/**
 * Only packaged builds report; dev, tests and hosted browser builds never do. An environment
 * opt-out also hides the consent question.
 */
export const isTelemetryAvailable = (): boolean =>
  typeof window !== "undefined" &&
  window.isPackaged === true &&
  window.telemetryDisabled !== true &&
  process.env.TEST !== "true" &&
  getTelemetryApiKey() !== undefined;

/**
 * Privacy-first client configuration: no autocapture (it records the text of whatever is clicked),
 * no session replay, no person profile unless someone is explicitly identified.
 */
export const buildPosthogConfig = (pathname: string): Partial<PostHogConfig> => ({
  api_host: API_HOST,
  autocapture: false,
  disable_session_recording: true,
  person_profiles: "identified_only",
  persistence: "localStorage",
  // The callback URL can contain a short-lived PKCE code or provider error details, and this
  // runs before the callback route can scrub it.
  capture_pageview: pathname !== "/auth/callback",
});

let started = false;
/** Properties offered before consent; attached once reporting starts. */
let pendingProperties: Record<string, unknown> = {};

/** Starts, resumes or stops reporting to match the saved choice. Safe to call repeatedly. */
export const applyTelemetryChoice = (choice: TelemetryChoice | undefined) => {
  const apiKey = getTelemetryApiKey();
  if (!apiKey || !isTelemetryAvailable()) return;

  if (choice === "granted") {
    if (started) {
      posthog.opt_in_capturing();
      return;
    }
    posthog.init(apiKey, buildPosthogConfig(window.location.pathname));
    started = true;
    posthog.register(pendingProperties);
    return;
  }

  if (started) {
    posthog.opt_out_capturing();
    posthog.reset();
  }
};

/** Sends an event only while reporting is on. */
export const trackEvent = (event: string, properties?: Record<string, unknown>) => {
  if (started && posthog.has_opted_in_capturing()) posthog.capture(event, properties);
};

/** Attaches properties to every event, once (and only while) reporting is on. */
export const registerTelemetryProperties = (properties: Record<string, unknown>) => {
  pendingProperties = { ...pendingProperties, ...properties };
  if (started) posthog.register(properties);
};
