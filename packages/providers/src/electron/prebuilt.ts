import { cp, mkdir, readFile, readdir, rename, rm, stat, writeFile } from "node:fs/promises";
import { basename, extname, join } from "node:path";
import * as v from "valibot";
import semver from "semver";
import { getBinName } from "@pipelab/constants";
import { parseJsonRecord } from "@pipelab/shared";
import { doctorScript } from "./prebuilt-doctor";
import { customizeMacApp } from "./prebuilt-macos";
import { customizeWindowsExecutable } from "./prebuilt-windows";

/**
 * A prebuilt Electron package: Electron and the Pipelab runtime, packaged once per platform and
 * published as a GitHub release asset, the same for every project. A project does not rebuild it.
 * It is copied and made the project's own: Electron Forge's per-project output is written into the
 * copy, with the same inputs and the same files.
 *
 *  - the app, the settings (`config.cjs`), the custom main code and `package.json`;
 *  - the executable's identity: name, icon and version resources on Windows; `.app`, helper apps,
 *    `Info.plist` and icon on macOS; the executable name on Linux;
 *  - `pipelab.json`, and the Doctor script on Windows.
 *
 * What Forge does that a copy cannot, a prebuilt does not offer and the build says so: extra npm
 * packages, ignore patterns, a different Electron version, ASAR packaging.
 */

export const PREBUILT_MANIFEST = "pipelab-prebuilt.json";

/** The asset of a target in a prebuilt release: `electron-<target id>.tar.gz`. */
export const prebuiltAssetName = (targetId: string) => `electron-${targetId}.tar.gz`;

const REPOSITORY = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;
const VERSION = /^[A-Za-z0-9_.+-]+$/;

export const prebuiltAssetUrl = (repository: string, version: string, targetId: string) => {
  if (!REPOSITORY.test(repository))
    throw new Error(`'${repository}' is not a GitHub repository (expected owner/name).`);
  if (!VERSION.test(version) || version.includes(".."))
    throw new Error(`'${version}' is not a release tag.`);
  return `https://github.com/${repository}/releases/download/${version}/${prebuiltAssetName(targetId)}`;
};

/** Written at the root of every prebuilt package by whoever publishes it. */
const manifestSchema = v.object({
  schema: v.literal(1),
  /** Product name the package was built with; names its executable or `.app`. */
  name: v.string(),
  /** Version of the prebuilt release. */
  version: v.string(),
  electron: v.string(),
  platform: v.picklist(["win32", "linux", "darwin"]),
  arch: v.string(),
});

export type PrebuiltManifest = v.InferOutput<typeof manifestSchema>;

export interface PrebuiltLocation {
  /** Folder to publish: the packaged app, with the executable or `.app`. */
  root: string;
  manifest: PrebuiltManifest;
  /** Folder holding the packaged app files (`resources/app`, or inside the `.app`). */
  appDir: string;
}

const exists = async (path: string) =>
  stat(path).then(
    () => true,
    () => false,
  );

/** Finds the package in an extracted archive, which may add one wrapping folder. */
export const locatePrebuilt = async (extracted: string): Promise<PrebuiltLocation> => {
  const entries = await readdir(extracted);
  const wrapped = entries.length === 1 ? join(extracted, entries[0]!) : undefined;
  for (const candidate of [extracted, ...(wrapped ? [wrapped] : [])]) {
    const manifestPath = join(candidate, PREBUILT_MANIFEST);
    if (!(await exists(manifestPath))) continue;
    const parsed = v.safeParse(
      manifestSchema,
      parseJsonRecord(await readFile(manifestPath, "utf8")),
    );
    if (!parsed.success)
      throw new Error(`${PREBUILT_MANIFEST} is not valid: ${parsed.issues[0]?.message}`);
    const manifest = parsed.output;
    const appDir =
      manifest.platform === "darwin"
        ? join(candidate, `${manifest.name}.app`, "Contents", "Resources", "app")
        : join(candidate, "resources", "app");
    if (!(await exists(join(appDir, "config.cjs"))))
      throw new Error(
        `The prebuilt has no unpacked app at ${appDir}. It must be built with ASAR packaging off so the app can be replaced.`,
      );
    return { root: candidate, manifest, appDir };
  }
  throw new Error(`No ${PREBUILT_MANIFEST} in the prebuilt archive: it is not a Pipelab prebuilt.`);
};

export type PrebuiltSettings = Record<string, unknown>;

const text = (value: unknown, fallback = "") => (typeof value === "string" ? value : fallback);

/** What a copy of the prebuilt cannot do, as the build asks for it. Empty when nothing is refused. */
export const unsupportedByPrebuilt = (
  settings: PrebuiltSettings,
  manifest: PrebuiltManifest,
): string[] => {
  const problems: string[] = [];
  const list = (key: string) => (Array.isArray(settings[key]) ? (settings[key] as unknown[]) : []);
  if (list("customPackages").length > 0)
    problems.push(
      "Custom packages are installed into the package, which a prebuilt does not do. Use the Electron build instead.",
    );
  if (list("ignore").length > 0)
    problems.push("Ignore patterns filter what is packaged, which a prebuilt does not do.");
  if (settings.disableAsarPackaging === false)
    problems.push("ASAR packaging is not offered: the app of a prebuilt must stay replaceable.");
  const wanted = text(settings.electronVersion);
  const has = semver.coerce(manifest.electron);
  if (wanted && has) {
    const range = semver.validRange(wanted);
    const matches = range
      ? semver.satisfies(has, range)
      : semver.eq(has, semver.coerce(wanted) ?? "0.0.0");
    if (!matches)
      problems.push(
        `Electron ${wanted} was asked for, and the prebuilt has Electron ${manifest.electron}. Use a prebuilt release with that version.`,
      );
  }
  if (has && semver.lt(has, "28.0.0"))
    problems.push(
      `The prebuilt has Electron ${manifest.electron}, which needs a transpilation step this build does not run.`,
    );
  return problems;
};

export interface CustomizePrebuiltOptions {
  location: PrebuiltLocation;
  /** The web app to run, from the Construct export or another build. */
  appFolder: string;
  /** The Electron settings of this build, with their defaults. */
  settings: PrebuiltSettings;
  log: (...args: unknown[]) => void;
  now?: () => Date;
}

export interface CustomizedPrebuilt {
  /** Folder to publish. */
  folder: string;
  /** The executable (a Windows `.exe`, a Linux binary) or the `.app`. */
  binary: string;
}

/** Makes a copy of a prebuilt the project's own. The folder must be a copy that may be changed. */
export const customizePrebuilt = async ({
  location,
  appFolder,
  settings,
  log,
  now = () => new Date(),
}: CustomizePrebuiltOptions): Promise<CustomizedPrebuilt> => {
  const { appDir, root, manifest } = location;
  const problems = unsupportedByPrebuilt(settings, manifest);
  if (problems.length > 0)
    throw new Error(`This build cannot use a prebuilt:\n- ${problems.join("\n- ")}`);

  const name = text(settings.name, "Pipelab");
  if (/[\\/:*?"<>|]/.test(name) || name === "." || name === "..")
    throw new Error(`'${name}' cannot name an executable: it has a path or reserved character.`);
  const appVersion = text(settings.appVersion, "1.0.0");
  const appBundleId = text(settings.appBundleId, "com.pipelab.app");
  const iconPath = text(settings.icon);

  const baked = parseJsonRecord(
    (await readFile(join(appDir, "config.cjs"), "utf8")).replace(/^module\.exports = /, ""),
  );
  const manifestPath = join(appDir, "package.json");
  const pkg = parseJsonRecord(await readFile(manifestPath, "utf8"));

  // The app, as Forge places it.
  const placedApp = join(appDir, "src", "app");
  await rm(placedApp, { recursive: true, force: true });
  await cp(appFolder, placedApp, { recursive: true, verbatimSymlinks: true });

  // The icon file travels with the app, and the runtime config points at it.
  if (text(baked.icon)) await rm(join(appDir, text(baked.icon)), { force: true });
  const runtimeIcon = iconPath ? `./${basename(iconPath)}` : "";
  if (iconPath) await cp(iconPath, join(appDir, basename(iconPath)));
  await writeFile(
    join(appDir, "config.cjs"),
    `module.exports = ${JSON.stringify({ ...settings, icon: runtimeIcon }, undefined, 2)}`,
    "utf8",
  );

  const customMainCode = text(settings.customMainCode);
  await mkdir(join(appDir, "src"), { recursive: true });
  if (customMainCode) await cp(customMainCode, join(appDir, "src", "custom-main.js"));
  else
    await writeFile(
      join(appDir, "src", "custom-main.js"),
      'console.log("No custom main code provided")',
      "utf8",
    );

  pkg.name = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  pkg.productName = name;
  await writeFile(manifestPath, JSON.stringify(pkg, null, 2), "utf8");

  // The executable's identity.
  const placeholder = manifest.name;
  let binary: string;
  if (manifest.platform === "win32") {
    const exe = join(root, getBinName(placeholder, "win32"));
    await customizeWindowsExecutable(exe, {
      name,
      appVersion,
      appCopyright: text(settings.appCopyright),
      author: text(settings.author),
      description: text(settings.description),
      icon: iconPath ? await readFile(iconPath) : undefined,
    });
    binary = join(root, getBinName(name, "win32"));
    if (binary !== exe) await rename(exe, binary);
    if (settings.enableDoctor === true)
      await writeFile(join(root, "doctor.bat"), doctorScript(name), "utf8");
  } else if (manifest.platform === "darwin") {
    if (iconPath && extname(iconPath).toLowerCase() !== ".icns")
      log(`The macOS icon should be an .icns file; '${basename(iconPath)}' is used as it is.`);
    binary = await customizeMacApp(root, {
      placeholderName: placeholder,
      placeholderBundleId: text(baked.appBundleId),
      name,
      appBundleId,
      appVersion,
      appCopyright: text(settings.appCopyright),
      appCategoryType: text(settings.appCategoryType),
      icon: iconPath || undefined,
    });
    log(
      "The app inside the .app bundle changed, which invalidates its code signature. Sign and notarize it after this build if you ship outside Steam.",
    );
  } else {
    const exe = join(root, getBinName(placeholder, "linux"));
    binary = join(root, getBinName(name, "linux"));
    if (binary !== exe) await rename(exe, binary);
  }

  const devDependencies = pkg.devDependencies;
  await writeFile(
    join(root, "pipelab.json"),
    JSON.stringify(
      {
        name,
        version: appVersion,
        description: text(settings.description),
        author: text(settings.author),
        engine: "Pipelab",
        runtimeVersion:
          typeof devDependencies === "object" && devDependencies !== null
            ? (devDependencies as Record<string, unknown>)["@pipelab/core"]
            : undefined,
        buildDate: now().toISOString(),
        platform: manifest.platform,
        arch: manifest.arch,
        electron: manifest.electron,
      },
      null,
      2,
    ),
    "utf8",
  );
  log(
    `Applied the project to the ${manifest.platform}/${manifest.arch} prebuilt ${manifest.version}`,
  );
  return { folder: root, binary };
};
