import * as v from "valibot";
import { parseOrUndefined } from "@pipelab/shared";
import type { BrowserProfileAuthStatus, BrowserProfileCandidate } from "@pipelab/shared";
import { access, mkdtemp, readdir, readFile, rm, stat } from "node:fs/promises";
import { existsSync } from "node:fs";
import { homedir, platform, tmpdir } from "node:os";
import { join, normalize, sep } from "node:path";
import type { ProviderHostContext } from "@pipelab/plugin-core";
import { ensureConstructChromium, loadConstructPlaywright } from "./playwright-runtime.js";
import { isAnonymousConstructSession } from "./assets/script.js";
import { preparePlaywrightProfile } from "./export-shared.js";

export type BrowserProfileOption = Pick<
  BrowserProfileCandidate,
  "browser" | "profileName" | "path"
>;

const constructLicenseResponseSchema = v.looseObject({
  request: v.optional(v.looseObject({ status: v.optional(v.unknown()) })),
  response: v.optional(
    v.looseObject({
      license: v.optional(
        v.looseObject({ type: v.optional(v.string()), reason: v.optional(v.string()) }),
      ),
      user: v.optional(v.looseObject({ username: v.optional(v.string()) })),
    }),
  ),
});

/** What Construct's login endpoints answer; shared by the profile and credential checks. */
export const constructLoginResponseSchema = v.looseObject({
  request: v.optional(v.looseObject({ status: v.optional(v.unknown()) })),
  response: v.optional(
    v.looseObject({ userID: v.optional(v.unknown()), token: v.optional(v.unknown()) }),
  ),
});

export const detectConstructAuthStatusFromResponse = (
  url: string,
  httpStatus: number,
  payload: unknown,
): BrowserProfileAuthStatus => {
  let requestUrl: URL;
  try {
    requestUrl = new URL(url);
  } catch {
    return "unknown";
  }
  if (requestUrl.hostname !== "account.construct.net") return "unknown";
  if (httpStatus === 401 || httpStatus === 403) return "not-authenticated";
  if (!payload || typeof payload !== "object") return "unknown";
  const body = parseOrUndefined(constructLoginResponseSchema, payload);
  if (!body) return "unknown";
  // The editor's own session exchange, which the export waits for as well. Its answer carries the
  // licence, not the account. An error is a stale token that the editor answers again; an "ok" that
  // grants the free licence is the visitor the editor carries on as.
  if (requestUrl.pathname === "/token.json") {
    if (body.request?.status !== "ok") return "unknown";
    return isAnonymousConstructSession(payload) ? "visitor" : "authenticated";
  }
  if (body.request?.status === "ok" && (body.response?.userID || body.response?.token)) {
    return "authenticated";
  }
  if (
    requestUrl.pathname === "/login.json" &&
    body.request?.status &&
    body.request.status !== "ok"
  ) {
    return "not-authenticated";
  }
  return "unknown";
};

export interface ConstructAuthWait {
  /** How long to wait for Construct to answer about the session. */
  waitMs: number;
  /**
   * What silence means once the editor itself has loaded. A strict check answers "not signed in",
   * as the export would; otherwise the answer stays unknown.
   */
  strict: boolean;
}

const DISCOVERY_AUTH_WAIT: ConstructAuthWait = { waitMs: 12_000, strict: false };

/** Waits for Construct to say whether the page's session is valid. */
export const waitForConstructAuthStatus = (
  page: import("playwright").Page,
  { waitMs, strict }: ConstructAuthWait,
) =>
  new Promise<BrowserProfileAuthStatus>((resolve) => {
    let editorLoaded = false;
    const timeout = setTimeout(
      () => finish(strict && editorLoaded ? "not-authenticated" : "unknown"),
      waitMs,
    );
    const finish = (status: BrowserProfileAuthStatus) => {
      clearTimeout(timeout);
      page.off("response", onResponse);
      resolve(status);
    };
    const onResponse = async (response: import("playwright").Response) => {
      const url = new URL(response.url());
      if (url.origin === "https://editor.construct.net" && response.ok()) editorLoaded = true;
      if (url.hostname !== "account.construct.net") return;
      const payload = await response.json().catch((): null => null);
      const status = detectConstructAuthStatusFromResponse(
        response.url(),
        response.status(),
        payload,
      );
      if (status !== "unknown") finish(status);
    };
    page.on("response", onResponse);
  });

/** Who an answer of the session exchange is for, and the licence it grants, such as `free`. */
export interface ConstructSessionDetails {
  /** The account's name, only when the session is signed in: a visitor has none. */
  username?: string;
  licenseType?: string;
  /** Why the licence is what it is, as Construct words it. */
  licenseReason?: string;
}

const constructSessionDetails = (payload: unknown): ConstructSessionDetails => {
  const body = parseOrUndefined(constructLicenseResponseSchema, payload);
  if (body?.request?.status !== "ok") return {};
  const { license, user } = body.response ?? {};
  return {
    username: user?.username?.trim() || undefined,
    licenseType: license?.type,
    licenseReason: license?.reason,
  };
};

const files = async (root: string): Promise<string[]> => {
  try {
    const entries = await readdir(root, { withFileTypes: true });
    return (
      await Promise.all(
        entries.map(async (entry) => {
          const path = join(root, entry.name);
          if (entry.isDirectory()) return files(path);
          return [path];
        }),
      )
    ).flat();
  } catch {
    return [];
  }
};

const newest = async (root: string) => {
  const paths = await files(root);
  let value = 0;
  for (const path of paths) {
    try {
      value = Math.max(value, (await stat(path)).mtimeMs);
    } catch {
      /* disappearing browser files */
    }
  }
  return value || null;
};

const constructStorageUpdatedAt = async (profile: string) => {
  const root = join(profile, "IndexedDB");
  let value = 0;
  try {
    for (const entry of await readdir(root, { withFileTypes: true })) {
      if (!entry.name.includes("construct.net")) continue;
      value = Math.max(value, (await newest(join(root, entry.name))) || 0);
    }
  } catch {
    /* profile may be incomplete */
  }
  return value || null;
};

/** Where each Chromium-based browser keeps its profiles. Firefox and Safari use other engines. */
const chromiumRoots = (): Array<[string, string]> => {
  const testProfileRoot = process.env.PIPELAB_TEST_CONSTRUCT_PROFILE_ROOT;
  if (process.env.PIPELAB_TEST_MODE === "true" && testProfileRoot) {
    return [["Chrome", testProfileRoot]];
  }
  const home = homedir();
  const config = process.env.XDG_CONFIG_HOME || join(home, ".config");
  if (platform() === "win32") {
    const local = process.env.LOCALAPPDATA || join(home, "AppData", "Local");
    const roaming = process.env.APPDATA || join(home, "AppData", "Roaming");
    return [
      ["Chrome", join(local, "Google", "Chrome", "User Data")],
      ["Chrome Beta", join(local, "Google", "Chrome Beta", "User Data")],
      ["Chrome Canary", join(local, "Google", "Chrome SxS", "User Data")],
      ["Edge", join(local, "Microsoft", "Edge", "User Data")],
      ["Chromium", join(local, "Chromium", "User Data")],
      ["Brave", join(local, "BraveSoftware", "Brave-Browser", "User Data")],
      ["Vivaldi", join(local, "Vivaldi", "User Data")],
      ["Opera", join(roaming, "Opera Software", "Opera Stable")],
      ["Opera GX", join(roaming, "Opera Software", "Opera GX Stable")],
    ];
  }
  if (platform() === "darwin") {
    const app = join(home, "Library", "Application Support");
    return [
      ["Chrome", join(app, "Google", "Chrome")],
      ["Chrome Beta", join(app, "Google", "Chrome Beta")],
      ["Chrome Canary", join(app, "Google", "Chrome Canary")],
      ["Edge", join(app, "Microsoft Edge")],
      ["Chromium", join(app, "Chromium")],
      ["Brave", join(app, "BraveSoftware", "Brave-Browser")],
      ["Vivaldi", join(app, "Vivaldi")],
      ["Opera", join(app, "com.operasoftware.Opera")],
      ["Opera GX", join(app, "com.operasoftware.OperaGX")],
      ["Arc", join(app, "Arc", "User Data")],
    ];
  }
  const flatpak = (app: string, ...segments: string[]) =>
    join(home, ".var", "app", app, "config", ...segments);
  return [
    ["Chrome", join(config, "google-chrome")],
    ["Chrome Beta", join(config, "google-chrome-beta")],
    ["Chrome Dev", join(config, "google-chrome-unstable")],
    ["Edge", join(config, "microsoft-edge")],
    ["Chromium", join(config, "chromium")],
    ["Brave", join(config, "BraveSoftware", "Brave-Browser")],
    ["Vivaldi", join(config, "vivaldi")],
    ["Opera", join(config, "opera")],
    ["Chrome (Flatpak)", flatpak("com.google.Chrome", "google-chrome")],
    ["Chromium (Flatpak)", flatpak("org.chromium.Chromium", "chromium")],
    ["Edge (Flatpak)", flatpak("com.microsoft.Edge", "microsoft-edge")],
    ["Brave (Flatpak)", flatpak("com.brave.Browser", "BraveSoftware", "Brave-Browser")],
    ["Chromium (Snap)", join(home, "snap", "chromium", "common", "chromium")],
  ];
};

/** The browser whose data folder holds a profile, when it is one of the known ones. */
export const browserForProfile = (profilePath: string): string | undefined => {
  const path = normalize(profilePath);
  return chromiumRoots().find(([, root]) => {
    const folder = normalize(root);
    return path === folder || path.startsWith(folder.endsWith(sep) ? folder : folder + sep);
  })?.[0];
};

interface ChromiumProfile {
  path: string;
  name: string;
}

const localStateSchema = v.looseObject({
  profile: v.optional(
    v.looseObject({
      info_cache: v.optional(v.record(v.string(), v.looseObject({ name: v.optional(v.string()) }))),
    }),
  ),
});

export const chromiumProfiles = async (root: string): Promise<ChromiumProfile[]> => {
  try {
    const state = v.parse(
      localStateSchema,
      JSON.parse(await readFile(join(root, "Local State"), "utf8")),
    );
    const profiles = Object.entries(state.profile?.info_cache || {}).map(([path, info]) => ({
      path,
      name: info.name || path,
    }));
    if (profiles.length) {
      return (
        await Promise.all(
          profiles.map(async (profile) => {
            const nestedRoot = join(root, profile.path);
            if (!existsSync(join(nestedRoot, "Local State"))) return [profile];
            const nestedProfiles = await chromiumProfiles(nestedRoot);
            return nestedProfiles.map((nested) => ({
              path: join(profile.path, nested.path),
              name: nested.name,
            }));
          }),
        )
      ).flat();
    }
  } catch {
    /* older or damaged browser state */
  }
  try {
    const found: ChromiumProfile[] = [];
    // Opera keeps its one profile in the browser's own folder rather than in a "Default" subfolder.
    if (existsSync(join(root, "Preferences"))) found.push({ path: "", name: "Default" });
    for (const entry of await readdir(root, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      const folder = join(root, entry.name);
      // A folder with its own "Local State" is a browser data folder holding profiles, not a profile.
      const nested = existsSync(join(folder, "Local State")) ? await chromiumProfiles(folder) : [];
      if (nested.length) {
        found.push(
          ...nested.map((profile) => ({ ...profile, path: join(entry.name, profile.path) })),
        );
      } else if (existsSync(join(folder, "Preferences"))) {
        found.push({ path: entry.name, name: entry.name });
      }
    }
    return found;
  } catch {
    return [];
  }
};

/** The check the export itself would pass: it waits as long as the export waits for Construct. */
const EXPORT_AUTH_WAIT: ConstructAuthWait = { waitMs: 30_000, strict: true };

/** What Pipelab sees in a profile: its Construct session, and the addons installed in the editor. */
export interface ChromiumProfileInspection
  extends
    Pick<BrowserProfileCandidate, "addonCount" | "authStatus" | "lastUpdatedAt" | "usable">,
    ConstructSessionDetails {
  /** The addons' storage keys, such as `plugin-myplugin`, sorted. */
  addons: string[];
}

export interface InspectChromiumProfileOptions {
  /** Stops the check and closes its browser. */
  signal?: AbortSignal;
  auth?: ConstructAuthWait;
}

/**
 * Opens a throwaway copy of a profile of any Chromium-based browser (Chrome, Edge, Brave, Opera,
 * Vivaldi, ...) in the same engine the export uses, and reads what Construct sees in it.
 */
export const inspectChromiumProfile = async (
  profile: string,
  context: ProviderHostContext,
  { signal, auth = EXPORT_AUTH_WAIT }: InspectChromiumProfileOptions = {},
): Promise<ChromiumProfileInspection> => {
  const { session, ...inspection } = await readChromiumProfile(profile, context, auth, signal);
  return {
    ...inspection,
    ...session,
    lastUpdatedAt: await constructStorageUpdatedAt(profile),
    usable: inspection.addonCount !== null,
  };
};

interface ProfileReading {
  addonCount: number | null;
  addons: string[];
  authStatus: BrowserProfileAuthStatus;
  session?: ConstructSessionDetails;
}

const unreadable: ProfileReading = { addonCount: null, addons: [], authStatus: "unknown" };

const readChromiumProfile = async (
  profile: string,
  context: ProviderHostContext,
  auth: ConstructAuthWait,
  signal?: AbortSignal,
): Promise<ProfileReading> => {
  try {
    await access(join(profile, "Preferences"));
  } catch {
    return unreadable;
  }
  const temp = await mkdtemp(join(tmpdir(), "pipelab-profile-"));
  try {
    const { packageDir, playwright } = await loadConstructPlaywright(context);
    const executablePath = await ensureConstructChromium({
      packageDir,
      playwright,
      node: await context.ensureNodeJS(),
      abortSignal: signal,
    });
    await preparePlaywrightProfile(profile, temp, () => {}, signal);
    const browserContext = await playwright.chromium.launchPersistentContext(temp, {
      executablePath,
      headless: true,
      locale: "en-US",
    });
    const close = () => void browserContext.close().catch(() => {});
    signal?.addEventListener("abort", close, { once: true });
    try {
      const page = await browserContext.newPage();
      let session: ConstructSessionDetails = {};
      page.on("response", async (response) => {
        const url = new URL(response.url());
        if (url.hostname !== "account.construct.net" || url.pathname !== "/token.json") return;
        const payload: unknown = await response.json().catch((): null => null);
        const details = constructSessionDetails(payload);
        if (details.licenseType) session = details;
      });
      const authStatusPromise = waitForConstructAuthStatus(page, auth);
      await page
        .goto("https://editor.construct.net/", { waitUntil: "domcontentloaded", timeout: 15000 })
        .catch(() => {});
      const authStatus = await authStatusPromise;
      const addons = await page.evaluate(async () => {
        const db = await new Promise<IDBDatabase | null>((resolve) => {
          const request = indexedDB.open("c3-addon-files");
          request.onsuccess = () => resolve(request.result);
          request.onerror = () => resolve(null);
        });
        if (!db) return [];
        const store = db.objectStoreNames.contains("keyvaluepairs")
          ? "keyvaluepairs"
          : db.objectStoreNames[0];
        if (!store) return [];
        return await new Promise<string[]>((resolve) => {
          const request = db.transaction(store).objectStore(store).getAllKeys();
          request.onsuccess = () => resolve(request.result.map(String));
          request.onerror = () => resolve([]);
        });
      });
      return { addonCount: addons.length, addons: addons.toSorted(), authStatus, session };
    } finally {
      signal?.removeEventListener("abort", close);
      await browserContext.close();
    }
  } catch {
    return unreadable;
  } finally {
    await rm(temp, { recursive: true, force: true }).catch(() => {});
  }
};

const discoverChromium = async (context: ProviderHostContext) => {
  const found: BrowserProfileCandidate[] = [];
  for (const [browser, root] of chromiumRoots()) {
    for (const profile of await chromiumProfiles(root)) {
      const path = normalize(join(root, profile.path));
      if (!existsSync(join(path, "Preferences"))) continue;
      const inspection = await readChromiumProfile(path, context, DISCOVERY_AUTH_WAIT);
      found.push({
        browser,
        profileName: profile.name,
        path,
        isDefault: ["", "Default"].includes(profile.path.split(/[\\/]/).pop() ?? ""),
        ...inspection,
        lastUpdatedAt: await constructStorageUpdatedAt(path),
        score: null,
        usable: inspection.addonCount !== null,
        reason:
          inspection.addonCount === null ? "Browser unavailable or profile is locked" : undefined,
      });
    }
  }
  return found;
};

/** List selectable Chromium profiles from local metadata without launching a browser. */
export const listChromiumBrowserProfiles = async (
  roots: Array<[string, string]> = chromiumRoots(),
): Promise<BrowserProfileOption[]> => {
  const profiles: BrowserProfileOption[] = [];
  for (const [browser, root] of roots) {
    for (const profile of await chromiumProfiles(root)) {
      const path = normalize(join(root, profile.path));
      try {
        await access(join(path, "Preferences"));
      } catch {
        continue;
      }
      profiles.push({ browser, profileName: profile.name, path });
    }
  }
  return profiles.toSorted(
    (a, b) => a.browser.localeCompare(b.browser) || a.profileName.localeCompare(b.profileName),
  );
};

/** Check a selected Chromium profile directly, including profiles outside discovered roots. */
export const isChromiumProfileDirectory = async (profile: string) => {
  try {
    await access(join(profile, "Preferences"));
    return true;
  } catch {
    return false;
  }
};

const discoverFirefox = async (): Promise<BrowserProfileCandidate[]> => {
  const root =
    platform() === "win32"
      ? join(process.env.APPDATA || join(homedir(), "AppData", "Roaming"), "Mozilla", "Firefox")
      : platform() === "darwin"
        ? join(homedir(), "Library", "Application Support", "Firefox")
        : join(homedir(), ".mozilla", "firefox");
  try {
    const ini = await readFile(join(root, "profiles.ini"), "utf8");
    return ini.split(/\n(?=\[Profile)/).flatMap((section) => {
      const path = section.match(/^Path=(.+)$/m)?.[1];
      if (!path) return [];
      const full = section.match(/^IsRelative=0$/m) ? path : join(root, path);
      const name = section.match(/^Name=(.+)$/m)?.[1] || full.split("/").pop() || "Firefox";
      const profile: BrowserProfileCandidate = {
        browser: "Firefox",
        profileName: name,
        path: normalize(full),
        isDefault: /^Default=1$/m.test(section),
        addonCount: null,
        authStatus: "unknown",
        lastUpdatedAt: null,
        score: null,
        usable: false,
        reason: "Firefox profile discovery is read-only; Construct export uses Chromium",
      };
      return [profile];
    });
  } catch {
    return [];
  }
};

const discoverSafari = async (): Promise<BrowserProfileCandidate[]> => {
  if (platform() !== "darwin") return [];
  const root = join(
    homedir(),
    "Library",
    "Containers",
    "com.apple.Safari",
    "Data",
    "Library",
    "Safari",
    "Profiles",
  );
  try {
    return (await readdir(root, { withFileTypes: true }))
      .filter((entry) => entry.isDirectory())
      .map((entry): BrowserProfileCandidate => ({
        browser: "Safari",
        profileName: entry.name,
        path: join(root, entry.name),
        isDefault: false,
        addonCount: null,
        authStatus: "unknown",
        lastUpdatedAt: null,
        score: null,
        usable: false,
        reason: "Safari automation cannot access normal browsing storage",
      }));
  } catch {
    return [];
  }
};

export const discoverBrowserProfiles = async (
  context: ProviderHostContext,
): Promise<BrowserProfileCandidate[]> => {
  const candidates = [
    ...(await discoverChromium(context)),
    ...(await discoverFirefox()),
    ...(await discoverSafari()),
  ];
  const maxAddons = Math.max(0, ...candidates.map((candidate) => candidate.addonCount || 0));
  const now = Date.now();
  for (const candidate of candidates) {
    if (!candidate.usable) continue;
    const addonScore = maxAddons ? ((candidate.addonCount || 0) / maxAddons) * 60 : 0;
    const ageDays = candidate.lastUpdatedAt ? (now - candidate.lastUpdatedAt) / 86400000 : 180;
    candidate.score = Math.round(
      addonScore + Math.max(0, 1 - ageDays / 180) * 35 + (candidate.isDefault ? 5 : 0),
    );
  }
  return candidates.toSorted(
    (a, b) =>
      (b.score ?? -1) - (a.score ?? -1) ||
      (b.addonCount ?? -1) - (a.addonCount ?? -1) ||
      (b.lastUpdatedAt ?? 0) - (a.lastUpdatedAt ?? 0) ||
      a.profileName.localeCompare(b.profileName),
  );
};
