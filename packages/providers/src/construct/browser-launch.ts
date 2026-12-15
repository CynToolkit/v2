import { spawn, type ChildProcess } from "node:child_process";
import { existsSync } from "node:fs";
import { homedir, platform } from "node:os";
import { basename, delimiter, dirname, join, normalize } from "node:path";
import type { ProviderHostContext } from "@pipelab/plugin-core";
import { browserForProfile } from "./browser-profiles.js";
import { ensureConstructChromium, loadConstructPlaywright } from "./playwright-runtime.js";

const EDITOR_URL = "https://editor.construct.net/";

/**
 * The command line that opens a browser on a profile. A profile folder inside a browser data
 * folder (it has a `Local State`) is picked by name; a profile that is the data folder itself, as
 * in Opera, is the data folder.
 */
export const profileLaunchArguments = (profilePath: string, url = EDITOR_URL): string[] => {
  const path = normalize(profilePath);
  const dataFolder = dirname(path);
  const insideDataFolder = existsSync(join(dataFolder, "Local State"));
  return [
    `--user-data-dir=${insideDataFolder ? dataFolder : path}`,
    ...(insideDataFolder ? [`--profile-directory=${basename(path)}`] : []),
    "--no-first-run",
    "--no-default-browser-check",
    url,
  ];
};

interface BrowserCommand {
  command: string;
  /** Goes before the profile arguments, as in `flatpak run <app>`. */
  prefix: string[];
}

const LINUX_COMMANDS: Record<string, string[]> = {
  Chrome: ["google-chrome-stable", "google-chrome"],
  "Chrome Beta": ["google-chrome-beta"],
  "Chrome Dev": ["google-chrome-unstable"],
  Edge: ["microsoft-edge-stable", "microsoft-edge"],
  Chromium: ["chromium", "chromium-browser"],
  "Chromium (Snap)": ["chromium"],
  Brave: ["brave-browser", "brave"],
  Vivaldi: ["vivaldi-stable", "vivaldi"],
  Opera: ["opera"],
};

const FLATPAK_APPS: Record<string, string> = {
  "Chrome (Flatpak)": "com.google.Chrome",
  "Chromium (Flatpak)": "org.chromium.Chromium",
  "Edge (Flatpak)": "com.microsoft.Edge",
  "Brave (Flatpak)": "com.brave.Browser",
};

const MAC_APPS: Record<string, string> = {
  Chrome: "Google Chrome",
  "Chrome Beta": "Google Chrome Beta",
  "Chrome Canary": "Google Chrome Canary",
  Edge: "Microsoft Edge",
  Chromium: "Chromium",
  Brave: "Brave Browser",
  Vivaldi: "Vivaldi",
  Opera: "Opera",
  "Opera GX": "Opera GX",
  Arc: "Arc",
};

const WINDOWS_EXECUTABLES: Record<string, string[]> = {
  Chrome: ["Google\\Chrome\\Application\\chrome.exe"],
  "Chrome Beta": ["Google\\Chrome Beta\\Application\\chrome.exe"],
  "Chrome Canary": ["Google\\Chrome SxS\\Application\\chrome.exe"],
  Edge: ["Microsoft\\Edge\\Application\\msedge.exe"],
  Chromium: ["Chromium\\Application\\chrome.exe"],
  Brave: ["BraveSoftware\\Brave-Browser\\Application\\brave.exe"],
  Vivaldi: ["Vivaldi\\Application\\vivaldi.exe"],
  Opera: ["Programs\\Opera\\opera.exe", "Opera\\opera.exe"],
  "Opera GX": ["Programs\\Opera GX\\opera.exe"],
};

const onPath = (name: string) =>
  (process.env.PATH || "")
    .split(delimiter)
    .map((dir) => join(dir, name))
    .find((candidate) => existsSync(candidate));

/** The installed browser that owns a profile, found where each system installs it. */
const installedBrowser = (browser: string): BrowserCommand | undefined => {
  if (platform() === "win32") {
    const roots = [
      process.env.LOCALAPPDATA,
      process.env.PROGRAMFILES,
      process.env["PROGRAMFILES(X86)"],
    ].filter((root): root is string => Boolean(root));
    for (const relative of WINDOWS_EXECUTABLES[browser] ?? []) {
      const found = roots.map((root) => join(root, relative)).find((path) => existsSync(path));
      if (found) return { command: found, prefix: [] };
    }
    return undefined;
  }
  if (platform() === "darwin") {
    const app = MAC_APPS[browser];
    for (const folder of ["/Applications", join(homedir(), "Applications")]) {
      const path = app && join(folder, `${app}.app`, "Contents", "MacOS", app);
      if (path && existsSync(path)) return { command: path, prefix: [] };
    }
    return undefined;
  }
  const flatpak = FLATPAK_APPS[browser];
  if (flatpak) {
    const command = onPath("flatpak");
    return command ? { command, prefix: ["run", flatpak] } : undefined;
  }
  const command = (LINUX_COMMANDS[browser] ?? []).map(onPath).find(Boolean);
  return command ? { command, prefix: [] } : undefined;
};

/** How long a browser has to stay open before Pipelab believes it started. */
const STARTUP_GRACE_MS = 2_000;

/**
 * A browser that cannot start, for instance with no display to show a window on, exits within
 * moments. One that hands the profile to a browser already running exits cleanly: that is success.
 */
export const stayedOpen = (child: ChildProcess) =>
  new Promise<void>((resolve, reject) => {
    let errors = "";
    child.stderr?.on("data", (chunk: Buffer) => (errors += chunk.toString()));
    const done = () => {
      clearTimeout(timer);
      child.stderr?.destroy();
    };
    const timer = setTimeout(() => {
      done();
      child.unref();
      resolve();
    }, STARTUP_GRACE_MS);
    child.once("exit", (code) => {
      done();
      if (code === 0) return resolve();
      const reason =
        errors
          .trim()
          .split("\n")
          .findLast((line) => line.trim()) ?? `code ${code}`;
      reject(new Error(`the browser closed right away (${reason.trim().slice(0, 160)})`));
    });
  });

export interface OpenedProfile {
  /** The browser that was opened, such as `Chromium`. */
  browser: string;
}

/**
 * Opens the browser a profile belongs to on that profile, at the Construct editor, so the person
 * can sign in. The browser keeps running on its own after this returns. A profile outside every
 * known browser folder is Pipelab's to open: it uses the Chromium the export runs on.
 */
export const openConstructProfile = async (
  profilePath: string,
  context: ProviderHostContext,
): Promise<OpenedProfile> => {
  const browser = browserForProfile(profilePath);
  let launch: BrowserCommand | undefined;
  if (browser) {
    launch = installedBrowser(browser);
    if (!launch) throw new Error(`${browser} is not installed where Pipelab looks for it.`);
  } else {
    const { packageDir, playwright } = await loadConstructPlaywright(context);
    const command = await ensureConstructChromium({
      packageDir,
      playwright,
      node: await context.ensureNodeJS(),
    });
    launch = { command, prefix: [] };
  }
  const child = spawn(launch.command, [...launch.prefix, ...profileLaunchArguments(profilePath)], {
    detached: true,
    stdio: ["ignore", "ignore", "pipe"],
  });
  await new Promise<void>((resolve, reject) => {
    child.once("spawn", resolve);
    child.once("error", reject);
  });
  await stayedOpen(child);
  return { browser: browser ?? "Chromium" };
};
