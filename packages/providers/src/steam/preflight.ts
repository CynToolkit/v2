import { runWithLiveLogs, type PipelabContext } from "@pipelab/plugin-core";
import type {
  ConnectionTestContext,
  ConnectionTestPrepareContext,
  PreflightResult,
} from "@pipelab/shared";
import { failed, unverifiable, verified } from "../preflight";
import { ensureSteamCmd } from "./ensure";
import { isPlausibleSteamWebApiKey, listSteamApps, SteamWebApiError } from "./web-api";

export interface SteamPreflightServices {
  context: PipelabContext;
}

const STEAM_LOGIN_TIMEOUT_MS = 30_000;

const notLoggedInMessage = (username: string) =>
  `SteamCMD is not logged in as '${username}'. Run \`pipelab settings integrations steam login\` in an interactive terminal, then rerun this workflow.`;

type SteamLogin = "accepted" | "rejected" | { unverifiable: string };

const logins = new Map<string, Promise<SteamLogin>>();

/** A Steam Publisher connection has a Web API key and no account name. */
const isPublisherConnection = (values: Record<string, string>) =>
  !String(values.username || "").trim() && Boolean(String(values.webApiKey || "").trim());

const testPublisherKey = async (key: string, signal?: AbortSignal): Promise<PreflightResult> => {
  if (!isPlausibleSteamWebApiKey(key)) return failed("The publisher Web API key is not valid.");
  try {
    const apps = await listSteamApps(key, signal);
    return verified(
      "Publisher Web API key accepted",
      `${apps.length} ${apps.length === 1 ? "app" : "apps"} visible to this key`,
    );
  } catch (error) {
    if (signal?.aborted) throw error;
    if (error instanceof SteamWebApiError)
      return error.kind === "rejected" ? failed(error.message) : unverifiable(error.message);
    return unverifiable("Steam could not be queried.");
  }
};

/**
 * Installs SteamCMD when it is missing, reporting what it is doing. It is not subject to the
 * check's timeout, which only starts once SteamCMD is there.
 */
export const prepareSteamConnection = async ({
  values,
  services,
  signal,
  report,
}: ConnectionTestPrepareContext<SteamPreflightServices>): Promise<void> => {
  // A publisher connection only calls the Web API; it has no use for SteamCMD.
  if (isPublisherConnection(values)) return;
  await ensureSteamCmd(services.context, () => {}, signal, report);
};

/**
 * One real SteamCMD login with the saved session.
 * `@NoPromptForPassword` makes a missing, expired or revoked session fail instead of waiting for a
 * password, so there is never a prompt. Steam being unreachable or rate limiting says nothing about
 * the credentials, so it is unverifiable. Callers asking for the same account share one SteamCMD
 * run.
 */
const login = (
  username: string,
  context: PipelabContext,
  signal?: AbortSignal,
): Promise<SteamLogin> => {
  const running = logins.get(username);
  if (running) return running;
  const attempt = (async (): Promise<SteamLogin> => {
    let launcher: string;
    try {
      launcher = await ensureSteamCmd(context, () => {}, signal);
    } catch (error) {
      return { unverifiable: error instanceof Error ? error.message : String(error) };
    }
    let output = "";
    const append = (data: string): void => void (output += data);
    const timeout = AbortSignal.timeout(STEAM_LOGIN_TIMEOUT_MS);
    try {
      await runWithLiveLogs(
        launcher,
        [
          "+@ShutdownOnFailedCommand",
          "1",
          "+@NoPromptForPassword",
          "1",
          "+login",
          username,
          "+quit",
        ],
        { cwd: context.getThirdPartyPath("steamcmd", process.platform), shell: false },
        () => {},
        { onStdout: append, onStderr: append },
        signal ? AbortSignal.any([signal, timeout]) : timeout,
      );
      return "accepted";
    } catch {
      if (/rate limit|no connection|timeout|could not connect/i.test(output)) {
        return {
          unverifiable: "Steam could not be reached or is rate limiting logins; try again later.",
        };
      }
      if (/FAILED|login failure|cached credentials|password|two-factor|steam guard/i.test(output)) {
        return "rejected";
      }
      return { unverifiable: "SteamCMD could not complete a login." };
    }
  })().finally(() => logins.delete(username));
  logins.set(username, attempt);
  return attempt;
};

/**
 * The Steam check, run once per connection before a run and by the Connections test. The login is
 * the only thing worth validating: Steam rejecting the saved session is `failed`. Whether the
 * account can reach an App ID or Depot ID is left to the upload, which reports Steam's own error.
 */
export const testSteamConnection = async ({
  values,
  services,
  signal,
}: ConnectionTestContext<SteamPreflightServices>): Promise<PreflightResult> => {
  if (isPublisherConnection(values))
    return testPublisherKey(String(values.webApiKey).trim(), signal);
  const username = String(values.username || "").trim();
  if (!username) return failed("The Steam account connection has no username.");
  const result = await login(username, services.context, signal);
  if (result === "accepted") {
    return verified(`Signed in to Steam as ${username}`, "Checked with SteamCMD's saved login");
  }
  if (result === "rejected") return failed(notLoggedInMessage(username));
  return unverifiable(result.unverifiable);
};
