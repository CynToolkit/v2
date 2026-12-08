import { cp, readFile, readdir, rename, rm, writeFile } from "node:fs/promises";
import { basename, join } from "node:path";
import { build, parse, type PlistValue } from "plist";

export interface MacIdentity {
  /** The product name the prebuilt was made with, which names its `.app` and executables. */
  placeholderName: string;
  /** The bundle id the prebuilt was made with; helper ids are derived from it. */
  placeholderBundleId: string;
  name: string;
  appBundleId: string;
  appVersion: string;
  appCopyright: string;
  appCategoryType: string;
  /** An `.icns` file; the bundle keeps its icon when omitted. */
  icon?: string;
}

type PlistObject = Record<string, PlistValue>;

const readPlist = async (path: string): Promise<PlistObject> => {
  const value = parse(await readFile(path, "utf8"));
  if (typeof value !== "object" || value === null || Array.isArray(value))
    throw new Error(`${path} is not a property list dictionary.`);
  return value as PlistObject;
};

const writePlist = (path: string, value: PlistObject) => writeFile(path, build(value), "utf8");

const HELPER = /^(.*) Helper(.*)\.app$/;

/**
 * Writes what Electron Forge writes into a macOS bundle: the names of the app, its executable and
 * its helper apps, their bundle ids, `Info.plist` (name, id, versions, copyright, category) and
 * the icon. Returns the path of the renamed `.app`. The bundle's code signature does not survive.
 */
export const customizeMacApp = async (
  packageRoot: string,
  identity: MacIdentity,
): Promise<string> => {
  const oldApp = join(packageRoot, `${identity.placeholderName}.app`);
  const contents = join(oldApp, "Contents");

  const frameworks = join(contents, "Frameworks");
  for (const entry of await readdir(frameworks)) {
    const match = HELPER.exec(entry);
    if (!match || match[1] !== identity.placeholderName) continue;
    const suffix = match[2] ?? "";
    const helperName = `${identity.name} Helper${suffix}`;
    const helper = join(frameworks, entry);
    const helperPlistPath = join(helper, "Contents", "Info.plist");
    const helperPlist = await readPlist(helperPlistPath);
    const oldExecutable = String(helperPlist.CFBundleExecutable ?? basename(entry, ".app"));
    const oldId = String(helperPlist.CFBundleIdentifier ?? "");
    await rename(
      join(helper, "Contents", "MacOS", oldExecutable),
      join(helper, "Contents", "MacOS", helperName),
    );
    helperPlist.CFBundleExecutable = helperName;
    helperPlist.CFBundleName = identity.name;
    helperPlist.CFBundleDisplayName = helperName;
    helperPlist.CFBundleIdentifier = oldId.startsWith(identity.placeholderBundleId)
      ? `${identity.appBundleId}${oldId.slice(identity.placeholderBundleId.length)}`
      : `${identity.appBundleId}.helper`;
    await writePlist(helperPlistPath, helperPlist);
    await rename(helper, join(frameworks, `${helperName}.app`));
  }

  const infoPath = join(contents, "Info.plist");
  const info = await readPlist(infoPath);
  const oldExecutable = String(info.CFBundleExecutable ?? identity.placeholderName);
  await rename(join(contents, "MacOS", oldExecutable), join(contents, "MacOS", identity.name));
  info.CFBundleExecutable = identity.name;
  info.CFBundleName = identity.name;
  info.CFBundleDisplayName = identity.name;
  info.CFBundleIdentifier = identity.appBundleId;
  info.CFBundleShortVersionString = identity.appVersion;
  info.CFBundleVersion = identity.appVersion;
  if (identity.appCopyright) info.NSHumanReadableCopyright = identity.appCopyright;
  if (identity.appCategoryType) info.LSApplicationCategoryType = identity.appCategoryType;

  if (identity.icon) {
    const resources = join(contents, "Resources");
    const oldIcon = typeof info.CFBundleIconFile === "string" ? info.CFBundleIconFile : undefined;
    if (oldIcon) {
      await rm(join(resources, oldIcon), { force: true });
      await rm(join(resources, `${oldIcon}.icns`), { force: true });
    }
    const iconName = basename(identity.icon);
    await cp(identity.icon, join(resources, iconName));
    info.CFBundleIconFile = iconName;
  }
  await writePlist(infoPath, info);

  const newApp = join(packageRoot, `${identity.name}.app`);
  if (newApp !== oldApp) await rename(oldApp, newApp);
  return newApp;
};

/** The properties of a bundle's main executable name and helper ids, for tests and diagnostics. */
export const readMacIdentity = async (app: string) => {
  const info = await readPlist(join(app, "Contents", "Info.plist"));
  return {
    info,
    helpers: (await readdir(join(app, "Contents", "Frameworks"))).filter((entry) =>
      entry.endsWith(".app"),
    ),
  };
};
