import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import type { Page } from "playwright";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fetchPackage, type ProviderHostContext } from "@pipelab/plugin-core";
import { loadConstructPlaywright } from "./playwright-runtime";

vi.mock("playwright", () => {
  throw new Error("Playwright must not be imported at startup");
});
vi.mock("@pipelab/plugin-core", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@pipelab/plugin-core")>()),
  fetchPackage: vi.fn(),
}));

afterEach(() => vi.clearAllMocks());
import {
  chromiumProfiles,
  detectConstructAuthStatusFromResponse,
  listChromiumBrowserProfiles,
  inspectChromiumProfile,
  waitForConstructAuthStatus,
} from "./browser-profiles";

test("discovers a nested Chromium profile as its own exact selection", async () => {
  const root = await mkdtemp(join(tmpdir(), "construct-nested-profile-"));
  const userData = join(root, "PipelabConstruct");
  const profile = join(userData, "Default");
  try {
    await mkdir(profile, { recursive: true });
    await writeFile(
      join(root, "Local State"),
      JSON.stringify({
        profile: { info_cache: { PipelabConstruct: { name: "PipelabConstruct" } } },
      }),
    );
    await writeFile(
      join(userData, "Local State"),
      JSON.stringify({ profile: { info_cache: { Default: { name: "Your Chromium" } } } }),
    );
    await writeFile(join(userData, "Preferences"), "outer metadata");
    await writeFile(join(profile, "Preferences"), "selected profile metadata");

    expect(await chromiumProfiles(root)).toEqual([
      { path: join("PipelabConstruct", "Default"), name: "Your Chromium" },
    ]);
    expect(fetchPackage).not.toHaveBeenCalled();
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("lists the profiles of a browser data folder rather than the folder itself", async () => {
  const root = await mkdtemp(join(tmpdir(), "construct-data-folder-"));
  const userData = join(root, "PipelabConstruct");
  try {
    await mkdir(join(userData, "Default"), { recursive: true });
    // The browser's own list is empty, as in Chromium; the folder inside has one of its own.
    await writeFile(join(root, "Local State"), JSON.stringify({ profile: { info_cache: {} } }));
    await writeFile(
      join(userData, "Local State"),
      JSON.stringify({ profile: { info_cache: { Default: { name: "Your Chromium" } } } }),
    );
    await writeFile(join(userData, "Preferences"), "outer metadata");
    await writeFile(join(userData, "Default", "Preferences"), "profile metadata");

    expect(await chromiumProfiles(root)).toEqual([
      { path: join("PipelabConstruct", "Default"), name: "Your Chromium" },
    ]);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("lists selectable Chromium profiles from local metadata only", async () => {
  const root = await mkdtemp(join(tmpdir(), "construct-profile-options-"));
  const profile = join(root, "Default");
  try {
    await mkdir(profile, { recursive: true });
    await writeFile(
      join(root, "Local State"),
      JSON.stringify({ profile: { info_cache: { Default: { name: "Construct profile" } } } }),
    );
    await writeFile(join(profile, "Preferences"), "profile metadata");

    expect(fetchPackage).not.toHaveBeenCalled();
    await expect(listChromiumBrowserProfiles([["Chromium", root]])).resolves.toEqual([
      { browser: "Chromium", profileName: "Construct profile", path: profile },
    ]);
    expect(fetchPackage).not.toHaveBeenCalled();
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test.each([
  [
    "https://account.construct.net/login.json",
    200,
    { request: { status: "ok" }, response: { userID: 123, token: "session" } },
    "authenticated",
  ],
  [
    "https://account.construct.net/account.json",
    200,
    { request: { status: "ok" }, response: { userID: 123 } },
    "authenticated",
  ],
  [
    "https://account.construct.net/login.json",
    200,
    { request: { status: "error" } },
    "not-authenticated",
  ],
  ["https://account.construct.net/login.json", 401, null, "not-authenticated"],
  [
    "https://account.construct.net/token.json",
    200,
    { request: { status: "ok" }, response: { license: "free", productType: "games" } },
    "authenticated",
  ],
  // A stale token is answered with an error first, and the editor asks again.
  ["https://account.construct.net/token.json", 200, { request: { status: "error" } }, "unknown"],
  // "ok" is also what a visitor who is not logged in gets, with the free licence.
  [
    "https://account.construct.net/token.json",
    200,
    {
      request: { status: "ok" },
      response: {
        license: { type: "free", reason: "Not logged in - no Game Jam license available." },
      },
    },
    "visitor",
  ],
  ["https://editor.construct.net/", 200, { request: { status: "ok" } }, "unknown"],
  ["not a URL", 200, null, "unknown"],
] as const)(
  "reports Construct auth status from login response %s",
  (url, status, payload, expected) => {
    expect(detectConstructAuthStatusFromResponse(url, status, payload)).toBe(expected);
  },
);

test("loads the managed Playwright package only for browser operations", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "construct-lazy-playwright-"));
  t.onTestFinished(() => rm(root, { recursive: true, force: true }));
  const previousBrowsersPath = process.env.PLAYWRIGHT_BROWSERS_PATH;
  t.onTestFinished(() => {
    if (previousBrowsersPath === undefined) delete process.env.PLAYWRIGHT_BROWSERS_PATH;
    else process.env.PLAYWRIGHT_BROWSERS_PATH = previousBrowsersPath;
  });
  const context: ProviderHostContext = {
    releaseTag: "latest",
    getPackagesPath: (...parts) => join(root, "packages", ...parts),
    getThirdPartyPath: (...parts) => join(root, "thirdparty", ...parts),
    getTempPath: (...parts) => join(root, "temp", ...parts),
    createTempFolder: async () => root,
    getCachePath: () => root,
    getPnpmPath: () => root,
    getNodePath: () => process.execPath,
    getConnectionsPath: () => root,
    ensureNodeJS: async () => process.execPath,
    ensurePNPM: async () => "pnpm",
    resolveBundledAsset: async () => root,
  };
  await expect(inspectChromiumProfile(join(root, "missing"), context)).resolves.toMatchObject({
    authStatus: "unknown",
    usable: false,
  });
  expect(fetchPackage).not.toHaveBeenCalled();

  const packageDir = join(root, "cached-runtime");
  await mkdir(packageDir);
  await writeFile(join(packageDir, "package.json"), '{"type":"commonjs"}');
  await writeFile(
    join(packageDir, "index.js"),
    'exports.chromium = { executablePath: () => "cached-chromium" };',
  );
  vi.mocked(fetchPackage).mockResolvedValue({ packageDir, resolvedVersion: "1.62.1" });
  const { playwright } = await loadConstructPlaywright(context);
  expect(playwright.chromium.executablePath()).toBe("cached-chromium");
  expect(fetchPackage).toHaveBeenCalledWith("playwright-core", "1.62.1", {
    installDeps: true,
    context,
  });

  // A download failure affects the requested inspection, not application startup.
  vi.mocked(fetchPackage).mockRejectedValue(new Error("offline"));
  const profile = join(root, "profile");
  await mkdir(profile);
  await writeFile(join(profile, "Preferences"), "{}");
  await expect(inspectChromiumProfile(profile, context)).resolves.toMatchObject({
    authStatus: "unknown",
    usable: false,
  });
  expect(fetchPackage).toHaveBeenCalledTimes(2);
});

test("lists a profile that the browser keeps in its own folder, as Opera does", async () => {
  const root = await mkdtemp(join(tmpdir(), "construct-opera-profile-"));
  try {
    await writeFile(join(root, "Preferences"), "profile metadata");

    await expect(listChromiumBrowserProfiles([["Opera", root]])).resolves.toEqual([
      { browser: "Opera", profileName: "Default", path: root },
    ]);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

describe("waiting for Construct to confirm a session", () => {
  const answer = (url: string, payload: unknown, status = 200) => ({
    url: () => url,
    ok: () => status < 400,
    status: () => status,
    json: async () => payload,
  });
  const fakePage = () => {
    const listeners = new Set<(response: ReturnType<typeof answer>) => void>();
    return {
      page: {
        on: (_event: string, listener: (response: ReturnType<typeof answer>) => void) =>
          listeners.add(listener),
        off: (_event: string, listener: (response: ReturnType<typeof answer>) => void) =>
          listeners.delete(listener),
      } as unknown as Page,
      emit: (response: ReturnType<typeof answer>) =>
        listeners.forEach((listener) => listener(response)),
    };
  };
  const token = "https://account.construct.net/token.json";

  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  test("waits past a rejected token for the visitor answer that follows", async () => {
    const { page, emit } = fakePage();
    const status = waitForConstructAuthStatus(page, { waitMs: 30_000, strict: true });

    emit(answer(token, { request: { status: "error" } }));
    await vi.advanceTimersByTimeAsync(1_500);
    emit(
      answer(token, {
        request: { status: "ok" },
        response: { license: { type: "free", reason: "Not logged in - no license." } },
      }),
    );

    await expect(status).resolves.toBe("visitor");
  });

  test("a strict check says not signed in when the editor loaded and the session never came", async () => {
    const { page, emit } = fakePage();
    const status = waitForConstructAuthStatus(page, { waitMs: 30_000, strict: true });

    emit(answer("https://editor.construct.net/", null));
    await vi.advanceTimersByTimeAsync(30_000);

    await expect(status).resolves.toBe("not-authenticated");
  });

  test("a lenient check leaves silence unknown", async () => {
    const { page, emit } = fakePage();
    const status = waitForConstructAuthStatus(page, { waitMs: 12_000, strict: false });

    emit(answer("https://editor.construct.net/", null));
    await vi.advanceTimersByTimeAsync(12_000);

    await expect(status).resolves.toBe("unknown");
  });

  test("a strict check stays unknown when the editor never loaded", async () => {
    const { page } = fakePage();
    const status = waitForConstructAuthStatus(page, { waitMs: 30_000, strict: true });

    await vi.advanceTimersByTimeAsync(30_000);

    await expect(status).resolves.toBe("unknown");
  });
});
