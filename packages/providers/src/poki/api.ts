import * as v from "valibot";
import { parseOrUndefined } from "@pipelab/shared";
import { chmod, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

/**
 * Poki's developer API, the one its own CLI talks to. Poki does not publish it, so every caller
 * treats an answer it does not recognize as "cannot tell", never as a result.
 */
const POKI_API = "https://devs-api.poki.io";
const REQUEST_TIMEOUT_MS = 8_000;

const pokiSavedAuthSchema = v.looseObject({
  access_token: v.optional(v.string()),
  access_type: v.optional(v.string()),
  refresh_token: v.optional(v.string()),
});

const readPokiAuth = async (root: string) => {
  for (const directory of ["poki", "Poki"]) {
    try {
      return v.parse(
        pokiSavedAuthSchema,
        JSON.parse(await readFile(join(root, directory, "auth.json"), "utf8")),
      );
    } catch {
      // Try the other directory name.
    }
  }
  return undefined;
};

const pokiHeaders = (authorization: string) => ({
  Authorization: authorization,
  "User-Agent": "poki-cli",
});

/** How a request with the saved login ended. */
export type PokiGetResult =
  | { kind: "response"; response: Response }
  | { kind: "no-login" }
  /** Poki refused the saved login and its refresh token. */
  | { kind: "rejected" }
  | { kind: "no-refresh" }
  | { kind: "unreachable" };

/**
 * Reads one path of Poki's API with the login saved under `root`. An expired token is refreshed in
 * memory and the request retried once: the login file is never written.
 */
export const pokiGet = async (
  root: string,
  path: string,
  signal?: AbortSignal,
): Promise<PokiGetResult> => {
  const auth = await readPokiAuth(root);
  if (!auth?.access_token) return { kind: "no-login" };
  const scheme = auth.access_type ?? "Bearer";
  const timeout = AbortSignal.timeout(REQUEST_TIMEOUT_MS);
  const abort = signal ? AbortSignal.any([signal, timeout]) : timeout;
  const open = (token: string) =>
    fetch(`${POKI_API}${path}`, { headers: pokiHeaders(`${scheme} ${token}`), signal: abort });
  try {
    let response = await open(auth.access_token);
    if (response.status === 401 && scheme !== "Token" && auth.refresh_token) {
      const refreshed = await fetch("https://auth.poki.io/auth/refresh", {
        method: "POST",
        headers: { "Content-Type": "application/json", "User-Agent": "poki-cli" },
        body: JSON.stringify({ refresh_token: auth.refresh_token }),
        signal: abort,
      });
      if (!refreshed.ok) return { kind: "rejected" };
      const token = parseOrUndefined(pokiSavedAuthSchema, await refreshed.json())?.access_token;
      if (!token) return { kind: "no-refresh" };
      response = await open(token);
    }
    return { kind: "response", response };
  } catch {
    return { kind: "unreachable" };
  }
};

export type PokiRefreshResult =
  /** The saved login now holds a fresh access token. */
  | "refreshed"
  /** There was nothing to refresh: no login, a developer token, or no refresh token. */
  | "unchanged"
  /** Poki refused the refresh token: the login has to be done again. */
  | "rejected"
  | "unreachable";

/**
 * Renews the access token and saves it in the login file, the way the Poki CLI does after a 401.
 * Poki's access tokens last two minutes, so a saved one is almost always expired. The CLI renews on
 * a 401, but the upload is big and Poki answers 401 early and closes the connection: the CLI then
 * sees `ECONNRESET` instead of the 401 and never renews. Renewing first avoids the 401.
 */
export const refreshPokiLogin = async (
  root: string,
  signal?: AbortSignal,
): Promise<PokiRefreshResult> => {
  for (const directory of ["poki", "Poki"]) {
    const path = join(root, directory, "auth.json");
    let saved: Record<string, unknown>;
    try {
      saved = JSON.parse(await readFile(path, "utf8"));
    } catch {
      continue;
    }
    const auth = parseOrUndefined(pokiSavedAuthSchema, saved);
    if (!auth?.refresh_token || (auth.access_type ?? "Bearer") === "Token") return "unchanged";
    const timeout = AbortSignal.timeout(REQUEST_TIMEOUT_MS);
    try {
      const response = await fetch("https://auth.poki.io/auth/refresh", {
        method: "POST",
        headers: { "Content-Type": "application/json", "User-Agent": "poki-cli" },
        body: JSON.stringify({ refresh_token: auth.refresh_token }),
        signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
      });
      if (response.status === 400 || response.status === 401 || response.status === 403)
        return "rejected";
      if (!response.ok) return "unreachable";
      const token = parseOrUndefined(pokiSavedAuthSchema, await response.json())?.access_token;
      if (!token) return "unreachable";
      await writeFile(path, JSON.stringify({ ...saved, access_token: token }), {
        encoding: "ascii",
        mode: 0o600,
      });
      await chmod(path, 0o600);
      return "refreshed";
    } catch {
      if (signal?.aborted) throw signal.reason;
      return "unreachable";
    }
  }
  return "unchanged";
};
