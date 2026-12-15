import { afterEach, describe, expect, it, vi } from "vitest";
import { discoverSteam } from "./web-api";

const KEY = "0123456789ABCDEF0123456789ABCDEF";

const answer = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

const stubFetch = (routes: Record<string, () => Response>) => {
  const fetchMock = vi.fn(async (input: URL | string) => {
    const url = new URL(String(input));
    const route = Object.entries(routes).find(([path]) => url.pathname.startsWith(`/${path}`));
    if (!route) throw new Error(`unexpected request ${url.pathname}`);
    return route[1]();
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
};

// The app list has the shape captured from the real endpoint (names and ids invented).
const appList = () =>
  answer({
    applist: {
      apps: {
        app: [
          { appid: 2, app_type: "demo", app_name: "Zeta Demo" },
          { appid: 1, app_type: "game", app_name: "Alpha" },
        ],
      },
    },
  });

afterEach(() => vi.unstubAllGlobals());

describe("Steam publisher Web API", () => {
  it("talks only HTTPS to partner.steam-api.com and keeps the key out of the URL", async () => {
    const fetchMock = stubFetch({ "ISteamApps/GetPartnerAppListForWebAPIKey/v2": appList });

    await discoverSteam({ values: { webApiKey: KEY }, scope: {} });

    const [url, init] = fetchMock.mock.calls[0] as unknown as [URL, RequestInit];
    expect(url.origin).toBe("https://partner.steam-api.com");
    expect(url.href).not.toContain(KEY);
    expect((init.headers as Record<string, string>)["x-webapi-key"]).toBe(KEY);
    expect(init.redirect).toBe("error");
  });

  it("lists the account's apps, sorted by name, demos marked", async () => {
    stubFetch({ "ISteamApps/GetPartnerAppListForWebAPIKey/v2": appList });

    const result = await discoverSteam({ values: { webApiKey: KEY }, scope: {} });

    expect(result).toEqual({
      status: "ok",
      options: {
        appId: [
          {
            label: "Alpha · 1",
            value: "1",
            icon: { type: "icon", icon: "mdi-gamepad-variant-outline" },
            metadata: { type: "game" },
          },
          {
            label: "Zeta Demo (demo) · 2",
            value: "2",
            icon: { type: "icon", icon: "mdi-test-tube" },
            metadata: { type: "demo" },
          },
        ],
      },
    });
  });

  it("lists the depots of a chosen app from the depot map keys", async () => {
    stubFetch({
      "ISteamApps/GetPartnerAppListForWebAPIKey/v2": appList,
      "ISteamApps/GetAppDepotVersions/v1": () =>
        answer({ response: { depots: { "12": {}, "11": {} }, result: 1, message: "" } }),
    });

    const result = await discoverSteam({ values: { webApiKey: KEY }, scope: { appId: "1" } });

    expect(result).toMatchObject({
      status: "ok",
      options: {
        depotId: [
          { label: "Depot 11", value: "11", icon: { type: "icon", icon: "mdi-database-outline" } },
          { label: "Depot 12", value: "12", icon: { type: "icon", icon: "mdi-database-outline" } },
        ],
      },
    });
  });

  it("offers no depot when the app has none", async () => {
    stubFetch({
      "ISteamApps/GetPartnerAppListForWebAPIKey/v2": appList,
      "ISteamApps/GetAppDepotVersions/v1": () => answer({ response: { result: 1, message: "" } }),
    });

    const result = await discoverSteam({ values: { webApiKey: KEY }, scope: { appId: "1" } });

    expect(result).toMatchObject({ status: "ok", options: { depotId: [] } });
  });

  it("is unavailable when Steam refuses the depot listing", async () => {
    stubFetch({
      "ISteamApps/GetPartnerAppListForWebAPIKey/v2": appList,
      "ISteamApps/GetAppDepotVersions/v1": () => answer({ response: { result: 2, message: "no" } }),
    });

    expect(
      await discoverSteam({ values: { webApiKey: KEY }, scope: { appId: "1" } }),
    ).toMatchObject({ status: "unavailable", kind: "failed" });
  });

  it("skips depots for an app the key cannot see", async () => {
    const fetchMock = stubFetch({ "ISteamApps/GetPartnerAppListForWebAPIKey/v2": appList });

    const result = await discoverSteam({ values: { webApiKey: KEY }, scope: { appId: "999" } });

    expect(result.status).toBe("ok");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("is not configured without a key, and never calls Steam", async () => {
    const fetchMock = stubFetch({});

    expect(await discoverSteam({ values: { username: "me" }, scope: {} })).toMatchObject({
      status: "unavailable",
      kind: "not-configured",
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("reports a rejected key without echoing it", async () => {
    stubFetch({ "ISteamApps/GetPartnerAppListForWebAPIKey/v2": () => answer({}, 403) });

    const result = await discoverSteam({ values: { webApiKey: KEY }, scope: {} });

    expect(result).toMatchObject({ status: "unavailable", kind: "failed" });
    expect(JSON.stringify(result)).not.toContain(KEY);
  });

  it("fails, naming where, when Steam's answer is not in the documented format", async () => {
    stubFetch({
      "ISteamApps/GetPartnerAppListForWebAPIKey/v2": () =>
        answer({ applist: { apps: { app: [{ appid: "1" }] } } }),
    });

    const result = await discoverSteam({ values: { webApiKey: KEY }, scope: {} });

    expect(result).toMatchObject({ status: "unavailable", kind: "failed" });
    expect(result.status === "unavailable" && result.reason).toContain("applist.apps.app.0.appid");
  });

  it("reports an unreachable Steam and an unreadable answer as failures", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new TypeError("fetch failed");
      }),
    );
    expect(await discoverSteam({ values: { webApiKey: KEY }, scope: {} })).toMatchObject({
      status: "unavailable",
      kind: "failed",
      reason: "Steam could not be reached.",
    });

    stubFetch({ "ISteamApps/GetPartnerAppListForWebAPIKey/v2": () => answer({ nothing: 1 }) });
    expect(await discoverSteam({ values: { webApiKey: KEY }, scope: {} })).toMatchObject({
      status: "unavailable",
      kind: "failed",
    });
  });

  it("refuses a key that cannot be an HTTP header value before any request", async () => {
    const fetchMock = stubFetch({});

    expect(await discoverSteam({ values: { webApiKey: "has space\nnewline" }, scope: {} })).toEqual(
      {
        status: "unavailable",
        kind: "failed",
        reason: "The publisher Web API key is not valid.",
      },
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
