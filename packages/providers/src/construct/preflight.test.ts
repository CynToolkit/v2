import { afterEach, describe, expect, it, vi } from "vitest";
import { inspectChromiumProfile } from "./browser-profiles";
import { openConstructProfile } from "./browser-launch";
import {
  checkConstructPreflight,
  checkConstructSource,
  reconnectConstructSource,
  testConstructConnection,
} from "./preflight";

vi.mock("./browser-launch", () => ({ openConstructProfile: vi.fn() }));
vi.mock("./browser-profiles", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./browser-profiles")>()),
  inspectChromiumProfile: vi.fn(),
}));

const context = {
  releaseTag: "latest",
  getPackagesPath: () => "",
  getThirdPartyPath: () => "",
  getTempPath: () => "",
  createTempFolder: async () => "",
  getCachePath: () => "",
  getPnpmPath: () => "",
  getNodePath: () => process.execPath,
  getConnectionsPath: () => "",
  ensureNodeJS: async () => process.execPath,
  ensurePNPM: async () => "pnpm",
  resolveBundledAsset: async () => "",
};

const login = (body: unknown, status = 200) =>
  vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(JSON.stringify(body), { status }));

afterEach(() => vi.restoreAllMocks());

describe("Construct account check", () => {
  it("verifies accepted credentials", async () => {
    login({ request: { status: "ok" }, response: { userID: 1, token: "t" } });
    await expect(
      testConstructConnection({ values: { username: "a", password: "b" }, services: {} }),
    ).resolves.toEqual({
      status: "verified",
      details: ["Signed in to Construct as a"],
    });
  });

  it("fails rejected credentials", async () => {
    login({ request: { status: "error" } });
    const result = await testConstructConnection({
      values: { username: "a", password: "b" },
      services: { context },
    });
    expect(result.status).toBe("failed");
  });

  it("does not block when Construct is unreachable", async () => {
    vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("offline"));
    const result = await testConstructConnection({
      values: { username: "a", password: "b" },
      services: { context },
    });
    expect(result.status).toBe("unverifiable");
  });

  it("leaves a referenced connection to its own check", async () => {
    const fetch = vi.spyOn(globalThis, "fetch");
    const result = await checkConstructPreflight({
      inputs: { accountConnectionId: "acc" },
      connectionValues: { acc: { username: "a", password: "b" } },
      services: { context },
    });
    expect(result).toBeUndefined();
    expect(fetch).not.toHaveBeenCalled();
  });

  it("fails a connection without credentials", async () => {
    const result = await testConstructConnection({ values: {}, services: {} });
    expect(result.status).toBe("failed");
  });
});

describe("Construct browser profile check", () => {
  const check = (customProfile = "/profiles/construct") =>
    checkConstructPreflight({
      inputs: { customProfile },
      connectionValues: {},
      services: { context },
    });
  const inspected = (authStatus: "authenticated" | "visitor" | "not-authenticated" | "unknown") =>
    vi.mocked(inspectChromiumProfile).mockResolvedValue({
      authStatus,
      addonCount: 0,
      addons: [],
      lastUpdatedAt: null,
      usable: true,
    });

  it("verifies a signed-in profile", async () => {
    inspected("authenticated");
    expect((await check())?.status).toBe("verified");
  });

  it("fails a signed-out profile", async () => {
    inspected("not-authenticated");
    expect((await check())?.status).toBe("failed");
  });

  it("lets a run go on as a visitor, with a warning", async () => {
    inspected("visitor");
    const result = await check();
    expect(result?.status).toBe("unverifiable");
    expect(result).toMatchObject({ reason: expect.stringContaining("visitor") });
  });

  it("fails a profile whose session cannot be confirmed", async () => {
    inspected("unknown");
    const result = await check();
    expect(result?.status).toBe("failed");
    expect(result).toMatchObject({ message: expect.stringContaining("could not confirm") });
  });

  it("fails when no profile is chosen", async () => {
    expect((await check(""))?.status).toBe("failed");
  });
});

describe("Construct source Test button", () => {
  const inspection = (
    authStatus: "authenticated" | "visitor" | "not-authenticated" | "unknown",
    overrides: {
      addons?: string[];
      licenseType?: string;
      username?: string;
      addonCount?: number | null;
      usable?: boolean;
    } = {},
  ) =>
    vi.mocked(inspectChromiumProfile).mockResolvedValue({
      authStatus,
      addonCount: 2,
      addons: ["behavior-sticky", "plugin-myplugin"],
      lastUpdatedAt: null,
      usable: true,
      ...overrides,
    });
  const test = (config: Record<string, unknown> = { profilePath: "/profiles/construct" }) =>
    checkConstructSource({ config, services: { context } });

  it("reports a signed-in profile as chips: session, edition, addons, version", async () => {
    inspection("authenticated", { licenseType: "personal" });

    expect(await test({ profilePath: "/profiles/construct", version: "r466-2" })).toEqual({
      status: "verified",
      details: ["Signed in to Construct"],
      facts: [
        { label: "Session", value: "Signed in", description: expect.any(String) },
        { label: "Edition", value: "Personal", description: expect.any(String) },
        {
          label: "Addons",
          value: "2",
          description: "sticky (behavior), myplugin (plugin)",
        },
        { label: "Construct", value: "r466-2" },
      ],
    });
  });

  it("names the account a signed-in profile belongs to, to tell several apart", async () => {
    inspection("authenticated", { username: "armaldio", licenseType: "free" });

    const result = await test();
    expect(result).toMatchObject({ details: ["Signed in to Construct as armaldio"] });
    expect(result.facts).toContainEqual({
      label: "Account",
      value: "armaldio",
      description: expect.any(String),
    });
  });

  it("names the free edition", async () => {
    inspection("authenticated", { licenseType: "free" });

    expect((await test()).facts).toContainEqual(
      expect.objectContaining({ label: "Edition", value: "Free" }),
    );
  });

  it("says in the Addons chip when the profile has none", async () => {
    inspection("authenticated", { addons: [], addonCount: 0 });

    expect((await test()).facts).toContainEqual({
      label: "Addons",
      value: "0",
      description: expect.stringContaining("No Construct addons"),
    });
  });

  it("warns about a visitor profile, with its chips", async () => {
    inspection("visitor");

    const result = await test();
    expect(result.status).toBe("unverifiable");
    expect(result).toMatchObject({ reason: expect.stringContaining("visitor") });
    expect(result.facts).toContainEqual(
      expect.objectContaining({ label: "Session", value: "Visitor" }),
    );
  });

  it("fails a profile that Construct gave no session at all", async () => {
    inspection("not-authenticated");

    expect(await test()).toMatchObject({
      status: "failed",
      message: expect.stringContaining("no session at all"),
    });
  });

  it("is unverifiable when Construct could not be reached", async () => {
    inspection("unknown");

    expect((await test()).status).toBe("unverifiable");
  });

  it("fails a profile that cannot be opened", async () => {
    inspection("unknown", { addonCount: null, usable: false });

    expect(await test()).toMatchObject({
      status: "failed",
      message: expect.stringContaining("could not open"),
    });
  });

  it("does not need the profile's session when an account Connection signs in", async () => {
    inspection("not-authenticated");

    expect(
      await test({ profilePath: "/profiles/construct", accountConnectionId: "construct-account" }),
    ).toMatchObject({
      status: "verified",
      details: [expect.stringContaining("account Connection")],
      facts: expect.arrayContaining([expect.objectContaining({ label: "Account" })]),
    });
  });

  it("asks for a profile first", async () => {
    expect((await test({ profilePath: "" })).status).toBe("failed");
    expect(inspectChromiumProfile).not.toHaveBeenCalled();
  });
});

describe("Construct source Reconnect button", () => {
  const reconnect = (config: Record<string, unknown> = { profilePath: "/profiles/construct" }) =>
    reconnectConstructSource({ config, services: { context } });

  it("opens the profile's browser and says what to do next", async () => {
    vi.mocked(openConstructProfile).mockResolvedValue({ browser: "Chromium" });

    expect(await reconnect()).toEqual({
      status: "verified",
      details: [expect.stringContaining("Chromium is open on this profile")],
    });
    expect(openConstructProfile).toHaveBeenCalledWith("/profiles/construct", context);
  });

  it("fails with the reason when the browser cannot be opened", async () => {
    vi.mocked(openConstructProfile).mockRejectedValue(new Error("Edge is not installed."));

    expect(await reconnect()).toMatchObject({
      status: "failed",
      message: expect.stringContaining("Edge is not installed."),
    });
  });

  it("asks for a profile first", async () => {
    expect((await reconnect({ profilePath: "" })).status).toBe("failed");
    expect(openConstructProfile).not.toHaveBeenCalled();
  });
});
