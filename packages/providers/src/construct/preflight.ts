import { parseOrUndefined } from "@pipelab/shared";
import type {
  ConnectionTestContext,
  PreflightContext,
  PreflightFact,
  PreflightResult,
  SourceCheckContext,
} from "@pipelab/shared";
import { failed, preflightSignal, unverifiable, verified, withFacts } from "../preflight";
import {
  browserForProfile,
  constructLoginResponseSchema,
  inspectChromiumProfile,
  type ChromiumProfileInspection,
} from "./browser-profiles";
import { openConstructProfile } from "./browser-launch";
import type { ProviderHostContext } from "@pipelab/plugin-core";

export interface ConstructPreflightServices {
  context: ProviderHostContext;
}

const LOGIN_URL = "https://account.construct.net/login.json";

/** Signs in with the account's credentials, which is the same request the export makes. Stores nothing. */
const verifyConstructAccount = async (
  username: string,
  password: string,
  signal?: AbortSignal,
): Promise<PreflightResult> => {
  if (!username || !password) return failed("The Construct account has no username or password.");
  const form = new FormData();
  form.append("username", username);
  form.append("password", password);
  form.append("productType", "games");
  let response: Response;
  try {
    response = await fetch(LOGIN_URL, {
      method: "POST",
      body: form,
      signal: preflightSignal(signal),
    });
  } catch {
    return unverifiable("Construct could not be reached.");
  }
  if (!response.ok) return unverifiable(`Construct answered with HTTP ${response.status}.`);
  const body = parseOrUndefined(
    constructLoginResponseSchema,
    await response.json().catch((): null => null),
  );
  if (body?.request?.status === "ok" && body.response?.token) {
    return verified(`Signed in to Construct as ${username}`);
  }
  if (body?.request?.status) return failed("Construct rejected this username and password.");
  return unverifiable("Construct gave no definitive answer.");
};

const PROFILE_UNCONFIRMED =
  "Pipelab could not confirm that the browser profile is signed in to Construct. Sign in to it in the browser, or choose a Construct account Connection.";

const PROFILE_VISITOR =
  "The browser profile is not signed in to Construct: the export runs as a visitor, on the free edition.";

/**
 * Opening the profile is what the export does first, so the check takes as long as that does: a
 * first run can download the browser, and Construct may need several seconds to renew a session.
 */
const PROFILE_CHECK_TIMEOUT_MS = 120_000;

/**
 * Reads the browser profile's Construct session in a throwaway copy of the profile, the way the
 * export will see it. A session that cannot be confirmed fails the check: the export would only
 * find out later, after the build began.
 */
const verifyConstructProfile = async (
  profilePath: string,
  context: ProviderHostContext,
  signal?: AbortSignal,
): Promise<PreflightResult> => {
  if (!profilePath) return failed("Choose a browser profile signed in to Construct.");
  const timeout = AbortSignal.timeout(PROFILE_CHECK_TIMEOUT_MS);
  const inspection = await inspectChromiumProfile(profilePath, context, {
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
  });
  if (inspection.authStatus === "not-authenticated") {
    return failed(
      "The browser profile is not signed in to Construct, or its session expired. Open the profile in its browser, sign in to Construct, then close the browser.",
    );
  }
  if (inspection.authStatus === "authenticated") {
    return verified("The browser profile is signed in to Construct");
  }
  // Some projects export fine on the free edition: the run goes on, as that visitor.
  if (inspection.authStatus === "visitor") return unverifiable(PROFILE_VISITOR);
  return failed(PROFILE_UNCONFIRMED);
};

export const checkConstructPreflight = async ({
  inputs,
  services,
  signal,
}: PreflightContext<ConstructPreflightServices>): Promise<PreflightResult | undefined> => {
  // A connected account was checked once, with the connection.
  if (String(inputs.accountConnectionId || "").trim()) return undefined;
  const username = String(inputs.username ?? "").trim();
  const password = String(inputs.password ?? "");
  if (username && password) return verifyConstructAccount(username, password, signal);
  return verifyConstructProfile(
    String(inputs.customProfile ?? "").trim(),
    services.context,
    signal,
  );
};

export const testConstructConnection = async ({
  values,
  signal,
}: ConnectionTestContext<unknown>): Promise<PreflightResult> =>
  verifyConstructAccount(
    String(values.username ?? "").trim(),
    String(values.password ?? ""),
    signal,
  );

/** The Test button waits less than a run does: it is a question asked by someone watching. */
const SOURCE_TEST_AUTH_WAIT_MS = 20_000;

const ADDON_KEY = /^(plugin|behavior|effect|theme|[a-z]+)-(.+)$/;
/** An addon's storage key, such as `plugin-myplugin`, as a person would name it. */
const addonName = (key: string): string => {
  const match = ADDON_KEY.exec(key);
  return match ? `${match[2]} (${match[1]})` : key;
};

const licenseName = (type: string): string =>
  type === "free" ? "Free" : type.charAt(0).toUpperCase() + type.slice(1);

const SESSION_FACTS: Record<ChromiumProfileInspection["authStatus"], [string, string]> = {
  authenticated: ["Signed in", "Construct knows this profile's account."],
  visitor: ["Visitor", "Construct gave this profile an anonymous session."],
  "not-authenticated": ["No session", "Construct gave this profile no session at all."],
  unknown: ["Unknown", "Construct did not answer in time."],
};

/** What Pipelab sees in the profile, as chips: session, edition, addons, browser, version. */
const sourceFacts = (
  config: Record<string, unknown>,
  profilePath: string,
  inspection: ChromiumProfileInspection,
  withAccount: boolean,
): PreflightFact[] => {
  const facts: PreflightFact[] = [];
  if (withAccount) {
    facts.push({
      label: "Account",
      value: "Connection",
      description: "The export signs in with the selected Construct account Connection.",
    });
  } else {
    const [value, description] = SESSION_FACTS[inspection.authStatus];
    facts.push({ label: "Session", value, description });
  }
  if (!withAccount && inspection.username) {
    facts.push({
      label: "Account",
      value: inspection.username,
      description: "The Construct account this profile is signed in to.",
    });
  }
  if (inspection.licenseType) {
    facts.push({
      label: "Edition",
      value: licenseName(inspection.licenseType),
      description: inspection.licenseReason ?? "The licence Construct gave this profile's session.",
    });
  }
  facts.push({
    label: "Addons",
    value: String(inspection.addons.length),
    description: inspection.addons.length
      ? inspection.addons.map(addonName).join(", ")
      : "No Construct addons in this profile: third-party plugins will be missing from the export.",
  });
  const browser = browserForProfile(profilePath);
  if (browser) facts.push({ label: "Browser", value: browser });
  const version = String(config.version ?? "").trim();
  if (version) facts.push({ label: "Construct", value: version });
  return facts;
};

/**
 * The Test button of the Construct source: what Pipelab sees in the chosen browser profile, which
 * is what the export starts from. It reports; the run's preflight is what blocks.
 */
export const checkConstructSource = async ({
  config,
  services,
  signal,
}: SourceCheckContext<ConstructPreflightServices>): Promise<PreflightResult> => {
  const profilePath = String(config.profilePath ?? "").trim();
  if (!profilePath) return failed("Choose a browser profile.");
  const withAccount = Boolean(String(config.accountConnectionId ?? "").trim());
  const timeout = AbortSignal.timeout(PROFILE_CHECK_TIMEOUT_MS);
  const inspection = await inspectChromiumProfile(profilePath, services.context, {
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    // The account signs in on its own, so the profile's session is only worth a short look.
    auth: withAccount
      ? { waitMs: 12_000, strict: false }
      : { waitMs: SOURCE_TEST_AUTH_WAIT_MS, strict: true },
  });
  if (!inspection.usable) {
    return failed(
      "Pipelab could not open this profile. Check that it still exists and close the browser that is using it.",
    );
  }
  const facts = sourceFacts(config, profilePath, inspection, withAccount);
  if (withAccount) {
    return withFacts(
      verified(
        "The export signs in with the Construct account Connection, not the profile's session",
      ),
      facts,
    );
  }
  if (inspection.authStatus === "authenticated") {
    return withFacts(
      verified(
        inspection.username
          ? `Signed in to Construct as ${inspection.username}`
          : "Signed in to Construct",
      ),
      facts,
    );
  }
  if (inspection.authStatus === "visitor") {
    return withFacts(
      unverifiable(
        [
          "Not signed in to Construct: the export runs as a visitor, on the free edition",
          "To use your account, open the profile in its browser and sign in to Construct, then close the browser.",
        ].join("\n"),
      ),
      facts,
    );
  }
  if (inspection.authStatus === "not-authenticated") {
    return withFacts(
      failed(
        [
          "Construct gave this profile no session at all: the export cannot start",
          "Open the profile in its browser and sign in to Construct, then close the browser.",
        ].join("\n"),
      ),
      facts,
    );
  }
  return unverifiable("Construct could not be reached, so the session could not be checked.");
};

/** The Reconnect button of the Construct source: opens the profile's browser to sign in. */
export const reconnectConstructSource = async ({
  config,
  services,
}: SourceCheckContext<ConstructPreflightServices>): Promise<PreflightResult> => {
  const profilePath = String(config.profilePath ?? "").trim();
  if (!profilePath) return failed("Choose a browser profile.");
  try {
    const { browser } = await openConstructProfile(profilePath, services.context);
    return verified(
      `${browser} is open on this profile. Sign in to Construct, close the browser, then press Test.`,
    );
  } catch (error) {
    return failed(
      `Pipelab could not open the profile: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
};
