import * as v from "valibot";
import type { ConnectionDiscoveryResult, IconType, ReleaseFieldOption } from "@pipelab/shared";

/**
 * The Steamworks publisher Web API, used only to read what a publisher account owns so the editor
 * can offer it as choices. Uploads still go through SteamCMD.
 *
 * Valve's requirements for a publisher key (partner.steamgames.com/doc/webapi_overview/auth):
 * keep it on a secure server, never ship it in a game client, and only send it over HTTPS to
 * `partner.steam-api.com`. So:
 * - this runs in the Pipelab backend, never in the browser UI or a game build;
 * - the host is fixed, requests are HTTPS only and never follow a redirect to another host;
 * - the key travels in the `x-webapi-key` header, which keeps it out of URLs and access logs;
 * - the key is never logged, never written to a workflow, and never handed to SteamCMD.
 */
const HOST = "https://partner.steam-api.com";
const REQUEST_TIMEOUT_MS = 15_000;

export class SteamWebApiError extends Error {
  constructor(
    message: string,
    /** `rejected`: Steam refused the key. `unreachable`: no answer. `unexpected`: an answer we could not read. */
    readonly kind: "rejected" | "unreachable" | "unexpected",
  ) {
    super(message);
    this.name = "SteamWebApiError";
  }
}

/** A header value cannot hold spaces or control characters; a key never does. */
export const isPlausibleSteamWebApiKey = (key: string) => /^[\x21-\x7e]{8,}$/.test(key);

const getJson = async (
  key: string,
  path: string,
  params: Record<string, string>,
  signal?: AbortSignal,
): Promise<unknown> => {
  const url = new URL(`${HOST}/${path}/`);
  for (const [name, value] of Object.entries(params)) url.searchParams.set(name, value);
  const timeout = AbortSignal.timeout(REQUEST_TIMEOUT_MS);
  let response: Response;
  try {
    response = await fetch(url, {
      headers: { "x-webapi-key": key, accept: "application/json" },
      redirect: "error",
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new SteamWebApiError("Steam could not be reached.", "unreachable");
  }
  if (response.status === 401 || response.status === 403)
    throw new SteamWebApiError(
      "Steam rejected the publisher API key (or this machine's IP is not on the key's allow list).",
      "rejected",
    );
  if (!response.ok)
    throw new SteamWebApiError(`Steam answered with HTTP ${response.status}.`, "unexpected");
  try {
    return await response.json();
  } catch {
    throw new SteamWebApiError("Steam's answer could not be read.", "unexpected");
  }
};

/** Reads an answer against its schema; a mismatch names where, never what the value was. */
const parse = <TSchema extends v.GenericSchema>(
  schema: TSchema,
  body: unknown,
): v.InferOutput<TSchema> => {
  const result = v.safeParse(schema, body);
  if (result.success) return result.output;
  throw new SteamWebApiError(
    `Steam's answer did not have the expected format (${v.getDotPath(result.issues[0]) ?? "root"}).`,
    "unexpected",
  );
};

export interface SteamApp {
  id: string;
  name: string;
  type: string;
}

/** `ISteamApps/GetPartnerAppListForWebAPIKey/v2`: every app the key's publisher group can see. */
const appListSchema = v.object({
  applist: v.object({
    apps: v.object({
      app: v.array(v.object({ appid: v.number(), app_type: v.string(), app_name: v.string() })),
    }),
  }),
});

export const listSteamApps = async (key: string, signal?: AbortSignal): Promise<SteamApp[]> => {
  const body = parse(
    appListSchema,
    await getJson(key, "ISteamApps/GetPartnerAppListForWebAPIKey/v2", {}, signal),
  );
  return body.applist.apps.app.map((app) => ({
    id: String(app.appid),
    name: app.app_name.trim(),
    type: app.app_type,
  }));
};

const DEPOT_VERSIONS = "ISteamApps/GetAppDepotVersions/v1";
// Real answer (captured): `{ response: { depots: { "<depotId>": {} }, result: 1, message: "" } }`. A
// depot's own entry carries nothing the editor needs, so only its id (the key) is read.
const depotVersionsSchema = v.object({
  response: v.looseObject({
    result: v.number(),
    message: v.optional(v.string()),
    depots: v.optional(v.record(v.pipe(v.string(), v.regex(/^\d+$/)), v.unknown())),
  }),
});

export const listSteamDepots = async (
  key: string,
  appId: string,
  signal?: AbortSignal,
): Promise<string[]> => {
  const { response } = parse(
    depotVersionsSchema,
    await getJson(key, DEPOT_VERSIONS, { appid: appId }, signal),
  );
  if (response.result !== 1) {
    throw new SteamWebApiError("Steam could not list the depots of this app.", "unexpected");
  }
  return Object.keys(response.depots ?? {}).sort((a, b) => Number(a) - Number(b));
};

const appTypeIcons: Record<string, string> = {
  game: "mdi-gamepad-variant-outline",
  demo: "mdi-test-tube",
  dlc: "mdi-puzzle-plus-outline",
  tool: "mdi-wrench-outline",
  application: "mdi-application-outline",
  music: "mdi-music-note",
  video: "mdi-movie-outline",
};
const appIcon = (app: SteamApp): IconType => ({
  type: "icon",
  icon: appTypeIcons[app.type] ?? "mdi-package-variant-closed",
});

const appLabel = (app: SteamApp) =>
  `${app.name || `App ${app.id}`}${app.type && app.type !== "game" ? ` (${app.type})` : ""} · ${app.id}`;

/**
 * What the editor offers for one Steam publisher key: its apps always, and the depots of
 * `scope.appId` once one is chosen. A failure of either call is `unavailable` with the reason, so
 * the fields stay inert instead of showing a partial list.
 */
export const discoverSteam = async ({
  values,
  scope,
  signal,
}: {
  values: Record<string, string>;
  scope: Record<string, string>;
  signal?: AbortSignal;
}): Promise<ConnectionDiscoveryResult> => {
  const key = String(values.webApiKey || "").trim();
  if (!key)
    return {
      status: "unavailable",
      kind: "not-configured",
      reason: "This connection has no publisher Web API key.",
    };
  if (!isPlausibleSteamWebApiKey(key))
    return {
      status: "unavailable",
      kind: "failed",
      reason: "The publisher Web API key is not valid.",
    };
  try {
    const apps = await listSteamApps(key, signal);
    const options: Record<string, ReleaseFieldOption[]> = {
      appId: apps
        .toSorted((a, b) => a.name.localeCompare(b.name) || Number(a.id) - Number(b.id))
        .map((app) => ({
          label: appLabel(app),
          value: app.id,
          icon: appIcon(app),
          metadata: { type: app.type },
        })),
    };
    const appId = /^\d+$/.test(scope.appId ?? "") ? scope.appId : undefined;
    if (appId && apps.some((app) => app.id === appId))
      options.depotId = (await listSteamDepots(key, appId, signal)).map((id) => ({
        label: `Depot ${id}`,
        value: id,
        icon: { type: "icon", icon: "mdi-database-outline" },
      }));
    return { status: "ok", options };
  } catch (error) {
    if (signal?.aborted) throw error;
    return {
      status: "unavailable",
      kind: "failed",
      reason: error instanceof SteamWebApiError ? error.message : "Steam could not be queried.",
    };
  }
};
