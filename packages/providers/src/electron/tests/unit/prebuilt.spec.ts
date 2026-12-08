import { execFileSync } from "node:child_process";
import { afterEach, describe, expect, it } from "vitest";
import { mkdir, mkdtemp, readFile, readdir, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { build } from "plist";
import * as ResEdit from "resedit";
import { runWorkflowTask } from "@pipelab/test-utils";
import {
  customizePrebuilt,
  locatePrebuilt,
  prebuiltAssetUrl,
  unsupportedByPrebuilt,
  type PrebuiltManifest,
} from "../../prebuilt";
import { readMacIdentity } from "../../prebuilt-macos";
import { readWindowsIdentity } from "../../prebuilt-windows";
import { electronPrebuiltWorkflowTaskFactory } from "../../prebuilt-task";
import type { ElectronWorkflowTaskServices } from "../../package-v2";
import { defaultElectronConfig } from "../../utils";

const roots: string[] = [];
const scratch = async () => {
  const path = await mkdtemp(join(tmpdir(), "pipelab-electron-prebuilt-"));
  roots.push(path);
  return path;
};

afterEach(async () => {
  await Promise.all(roots.splice(0).map((root) => rm(root, { recursive: true, force: true })));
});

const PLACEHOLDER = "Placeholder";
const PLACEHOLDER_ID = "com.example.placeholder";

const manifestOf = (platform: PrebuiltManifest["platform"], arch = "x64"): PrebuiltManifest => ({
  schema: 1,
  name: PLACEHOLDER,
  version: "1.2.0",
  electron: "39.2.3",
  platform,
  arch,
});

/** The unpacked app every prebuilt carries, with the placeholder's own config and icon. */
const writeApp = async (appDir: string) => {
  await mkdir(join(appDir, "src", "app"), { recursive: true });
  await writeFile(
    join(appDir, "config.cjs"),
    `module.exports = ${JSON.stringify({ ...defaultElectronConfig, name: PLACEHOLDER, appBundleId: PLACEHOLDER_ID, icon: "./placeholder.ico" }, undefined, 2)}`,
  );
  await writeFile(
    join(appDir, "package.json"),
    JSON.stringify({
      name: "placeholder",
      version: "0.9.9",
      type: "module",
      devDependencies: { "@pipelab/core": "1.4.9" },
    }),
  );
  await writeFile(join(appDir, "placeholder.ico"), "placeholder icon");
  await writeFile(join(appDir, "src", "app", "index.html"), "placeholder app");
};

const writeManifest = (root: string, manifest: PrebuiltManifest) =>
  writeFile(join(root, "pipelab-prebuilt.json"), JSON.stringify(manifest));

const linuxPrebuilt = async (root: string) => {
  await mkdir(root, { recursive: true });
  await writeFile(join(root, PLACEHOLDER), "#!/bin/sh\n", { mode: 0o755 });
  await writeApp(join(root, "resources", "app"));
  await writeManifest(root, manifestOf("linux"));
};

const TINY_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
  "base64",
);

/** An `.ico` holding one PNG image, the form Windows icons take since Vista. */
const icoOf = () => {
  const header = Buffer.alloc(22);
  header.writeUInt16LE(1, 2); // icon
  header.writeUInt16LE(1, 4); // one image
  header.writeUInt8(1, 6); // width
  header.writeUInt8(1, 7); // height
  header.writeUInt16LE(1, 10); // planes
  header.writeUInt16LE(32, 12); // bits per pixel
  header.writeUInt32LE(TINY_PNG.length, 14);
  header.writeUInt32LE(22, 18);
  return Buffer.concat([header, TINY_PNG]);
};

/** A real, empty PE file with a version resource, as an Electron executable has. */
const windowsExecutable = () => {
  const exe = ResEdit.NtExecutable.createEmpty(false, false);
  const resources = ResEdit.NtExecutableResource.from(exe);
  const info = ResEdit.Resource.VersionInfo.createEmpty();
  info.setStringValues({ lang: 1033, codepage: 1200 }, { ProductName: "Electron" });
  info.outputToResourceEntries(resources.entries);
  ResEdit.Resource.IconGroupEntry.replaceIconsForResource(
    resources.entries,
    1,
    1033,
    ResEdit.Data.IconFile.from(icoOf()).icons.map((item) => item.data),
  );
  resources.outputResource(exe);
  return Buffer.from(exe.generate());
};

const windowsPrebuilt = async (root: string) => {
  await mkdir(root, { recursive: true });
  await writeFile(join(root, `${PLACEHOLDER}.exe`), windowsExecutable());
  await writeApp(join(root, "resources", "app"));
  await writeManifest(root, manifestOf("win32"));
};

const macPrebuilt = async (root: string) => {
  const contents = join(root, `${PLACEHOLDER}.app`, "Contents");
  await mkdir(join(contents, "MacOS"), { recursive: true });
  await mkdir(join(contents, "Resources"), { recursive: true });
  await writeFile(join(contents, "MacOS", PLACEHOLDER), "binary", { mode: 0o755 });
  await writeFile(join(contents, "Resources", "placeholder.icns"), "placeholder icon");
  await writeFile(
    join(contents, "Info.plist"),
    build({
      CFBundleExecutable: PLACEHOLDER,
      CFBundleName: PLACEHOLDER,
      CFBundleDisplayName: PLACEHOLDER,
      CFBundleIdentifier: PLACEHOLDER_ID,
      CFBundleIconFile: "placeholder.icns",
      CFBundleShortVersionString: "0.9.9",
    }),
  );
  for (const suffix of ["", " (GPU)", " (Renderer)"]) {
    const helper = join(contents, "Frameworks", `${PLACEHOLDER} Helper${suffix}.app`, "Contents");
    await mkdir(join(helper, "MacOS"), { recursive: true });
    await writeFile(join(helper, "MacOS", `${PLACEHOLDER} Helper${suffix}`), "helper");
    await writeFile(
      join(helper, "Info.plist"),
      build({
        CFBundleExecutable: `${PLACEHOLDER} Helper${suffix}`,
        CFBundleName: `${PLACEHOLDER} Helper${suffix}`,
        CFBundleIdentifier: `${PLACEHOLDER_ID}.helper${suffix ? `.${suffix.replace(/[ ()]/g, "")}` : ""}`,
      }),
    );
  }
  await writeApp(join(contents, "Resources", "app"));
  await writeManifest(root, manifestOf("darwin", "arm64"));
};

const webApp = async (base: string) => {
  const folder = join(base, "web");
  await mkdir(folder, { recursive: true });
  await writeFile(join(folder, "index.html"), "project app");
  return folder;
};

const settings = (overrides: Record<string, unknown> = {}) => ({
  ...defaultElectronConfig,
  name: "My Game",
  appBundleId: "com.example.mygame",
  appVersion: "2.3.4",
  appCopyright: "Copyright 2026 Me",
  author: "Me Studio",
  description: "A game",
  appCategoryType: "public.app-category.games",
  width: 1280,
  ...overrides,
});

const read = async (path: string) => JSON.parse(await readFile(path, "utf8"));
const readConfig = async (appDir: string) =>
  JSON.parse(
    (await readFile(join(appDir, "config.cjs"), "utf8")).replace(/^module\.exports = /, ""),
  );

describe("Electron prebuilt package customization", () => {
  it("makes a Linux package the project's own", async () => {
    const base = await scratch();
    const root = join(base, "pkg");
    await linuxPrebuilt(root);
    const location = await locatePrebuilt(root);
    const logs: unknown[][] = [];

    const result = await customizePrebuilt({
      location,
      appFolder: await webApp(base),
      settings: settings(),
      log: (...args) => logs.push(args),
      now: () => new Date("2026-01-02T03:04:05.000Z"),
    });

    expect(result.binary).toBe(join(root, "My Game"));
    expect((await stat(result.binary)).isFile()).toBe(true);
    await expect(stat(join(root, PLACEHOLDER))).rejects.toThrow();
    const appDir = join(root, "resources", "app");
    expect(await readFile(join(appDir, "src", "app", "index.html"), "utf8")).toBe("project app");
    expect(await readConfig(appDir)).toMatchObject({ name: "My Game", width: 1280, icon: "" });
    expect((await read(join(appDir, "package.json"))).productName).toBe("My Game");
    expect(await readFile(join(appDir, "src", "custom-main.js"), "utf8")).toContain(
      "No custom main code",
    );
    expect(await read(join(root, "pipelab.json"))).toMatchObject({
      name: "My Game",
      version: "2.3.4",
      platform: "linux",
      electron: "39.2.3",
      runtimeVersion: "1.4.9",
      buildDate: "2026-01-02T03:04:05.000Z",
    });
  });

  it("writes the version resource, icon and name into a Windows executable", async () => {
    const base = await scratch();
    const root = join(base, "pkg");
    await windowsPrebuilt(root);
    await writeFile(join(base, "game.ico"), icoOf());

    const result = await customizePrebuilt({
      location: await locatePrebuilt(root),
      appFolder: await webApp(base),
      settings: settings({ icon: join(base, "game.ico"), enableDoctor: true }),
      log: () => {},
    });

    expect(result.binary).toBe(join(root, "My Game.exe"));
    await expect(stat(join(root, `${PLACEHOLDER}.exe`))).rejects.toThrow();
    const identity = await readWindowsIdentity(result.binary);
    expect(identity.strings).toMatchObject({
      ProductName: "My Game",
      FileDescription: "A game",
      CompanyName: "Me Studio",
      LegalCopyright: "Copyright 2026 Me",
      InternalName: "My Game",
      OriginalFilename: "My Game.exe",
      ProductVersion: "2.3.4",
    });
    expect(identity.fileVersion).toBe("2.3.4.0");
    expect(identity.iconGroups).toBe(1);
    expect(await readFile(join(root, "doctor.bat"), "utf8")).toContain("My Game Doctor");
    expect(await readConfig(join(root, "resources", "app"))).toMatchObject({
      icon: "./game.ico",
    });
    // The placeholder's icon file is gone from the app.
    expect((await readdir(join(root, "resources", "app"))).sort()).toEqual([
      "config.cjs",
      "game.ico",
      "package.json",
      "src",
    ]);
  });

  it("renames the .app, its executables and helpers and rewrites Info.plist on macOS", async () => {
    const base = await scratch();
    const root = join(base, "pkg");
    await macPrebuilt(root);
    await writeFile(join(base, "game.icns"), "project icon");
    const logs: unknown[][] = [];

    const result = await customizePrebuilt({
      location: await locatePrebuilt(root),
      appFolder: await webApp(base),
      settings: settings({ icon: join(base, "game.icns") }),
      log: (...args) => logs.push(args),
    });

    const app = join(root, "My Game.app");
    expect(result.binary).toBe(app);
    await expect(stat(join(root, `${PLACEHOLDER}.app`))).rejects.toThrow();
    expect((await stat(join(app, "Contents", "MacOS", "My Game"))).isFile()).toBe(true);
    const { info, helpers } = await readMacIdentity(app);
    expect(info).toMatchObject({
      CFBundleExecutable: "My Game",
      CFBundleName: "My Game",
      CFBundleDisplayName: "My Game",
      CFBundleIdentifier: "com.example.mygame",
      CFBundleShortVersionString: "2.3.4",
      CFBundleVersion: "2.3.4",
      NSHumanReadableCopyright: "Copyright 2026 Me",
      LSApplicationCategoryType: "public.app-category.games",
      CFBundleIconFile: "game.icns",
    });
    expect(helpers.sort()).toEqual([
      "My Game Helper (GPU).app",
      "My Game Helper (Renderer).app",
      "My Game Helper.app",
    ]);
    const gpu = join(app, "Contents", "Frameworks", "My Game Helper (GPU).app", "Contents");
    expect((await stat(join(gpu, "MacOS", "My Game Helper (GPU)"))).isFile()).toBe(true);
    const { info: gpuInfo } = await readMacIdentity(app);
    expect(gpuInfo).toBeDefined();
    expect(await readFile(join(gpu, "Info.plist"), "utf8")).toContain(
      "com.example.mygame.helper.GPU",
    );
    expect((await readdir(join(app, "Contents", "Resources"))).sort()).toEqual([
      "app",
      "game.icns",
    ]);
    expect(logs.flat().join(" ")).toContain("code signature");
  });

  it("refuses what a copy of a prebuilt cannot do", async () => {
    const manifest = manifestOf("linux");
    expect(unsupportedByPrebuilt(settings(), manifest)).toEqual([]);
    expect(unsupportedByPrebuilt(settings({ electronVersion: "39.2.3" }), manifest)).toEqual([]);
    expect(unsupportedByPrebuilt(settings({ electronVersion: "^39.0.0" }), manifest)).toEqual([]);
    const problems = unsupportedByPrebuilt(
      settings({
        customPackages: ["left-pad"],
        ignore: ["^/docs"],
        disableAsarPackaging: false,
        electronVersion: "38.0.0",
      }),
      manifest,
    ).join("\n");
    expect(problems).toContain("Custom packages");
    expect(problems).toContain("Ignore patterns");
    expect(problems).toContain("ASAR");
    expect(problems).toContain("Electron 38.0.0 was asked for");
    expect(
      unsupportedByPrebuilt(settings(), { ...manifest, electron: "27.1.0" }).join("\n"),
    ).toContain("transpilation");

    const base = await scratch();
    const root = join(base, "pkg");
    await linuxPrebuilt(root);
    await expect(
      customizePrebuilt({
        location: await locatePrebuilt(root),
        appFolder: await webApp(base),
        settings: settings({ customPackages: ["left-pad"] }),
        log: () => {},
      }),
    ).rejects.toThrow("cannot use a prebuilt");
    // Nothing was changed.
    expect(await readFile(join(root, "resources", "app", "src", "app", "index.html"), "utf8")).toBe(
      "placeholder app",
    );
  });

  it("refuses a product name that is not a file name", async () => {
    const base = await scratch();
    const root = join(base, "pkg");
    await linuxPrebuilt(root);
    await expect(
      customizePrebuilt({
        location: await locatePrebuilt(root),
        appFolder: await webApp(base),
        settings: settings({ name: "../escape" }),
        log: () => {},
      }),
    ).rejects.toThrow("cannot name an executable");
  });

  it("finds a package inside a wrapping folder and rejects what is not a prebuilt", async () => {
    const base = await scratch();
    await linuxPrebuilt(join(base, "archive", "package"));
    expect((await locatePrebuilt(join(base, "archive"))).root).toBe(
      join(base, "archive", "package"),
    );

    await mkdir(join(base, "empty"));
    await expect(locatePrebuilt(join(base, "empty"))).rejects.toThrow("not a Pipelab prebuilt");

    await mkdir(join(base, "no-app"));
    await writeManifest(join(base, "no-app"), manifestOf("linux"));
    await expect(locatePrebuilt(join(base, "no-app"))).rejects.toThrow("ASAR packaging off");
  });

  it("builds the asset address from a repository and a release tag", () => {
    expect(prebuiltAssetUrl("owner/prebuilts", "v1.2.0", "macos-arm64")).toBe(
      "https://github.com/owner/prebuilts/releases/download/v1.2.0/electron-macos-arm64.tar.gz",
    );
    expect(() => prebuiltAssetUrl("not a repo", "v1", "linux-x64")).toThrow("not a GitHub");
    expect(() => prebuiltAssetUrl("owner/repo", "../x", "linux-x64")).toThrow("not a release tag");
  });
});

describe("Electron prebuilt workflow task", () => {
  const artifacts = {
    "electron-build": {
      descriptor: {
        kind: "application" as const,
        technology: "electron",
        platform: "linux" as const,
        architecture: "x64" as const,
        container: "directory" as const,
      },
    },
  };

  const archiveOf = async (base: string, platform: "linux" | "win32") => {
    const source = join(base, "archive-source");
    if (platform === "linux") await linuxPrebuilt(source);
    else await windowsPrebuilt(source);
    const archive = join(base, "release.tar.gz");
    execFileSync("tar", ["-czf", archive, "-C", source, "."]);
    return archive;
  };

  const services = (base: string, archive: string, downloads: string[]) =>
    ({
      context: { getThirdPartyPath: (...segments: string[]) => join(base, "tools", ...segments) },
      executables: { node: process.execPath, pnpm: "pnpm" },
      workflowCachePath: join(base, "cache"),
      downloadPrebuilt: async (url: string, destination: string) => {
        downloads.push(url);
        await writeFile(destination, await readFile(archive));
      },
    }) as unknown as ElectronWorkflowTaskServices;

  const inputs = (base: string, overrides: Record<string, unknown> = {}) => ({
    "input-folder": join(base, "web"),
    prebuiltRepository: "owner/prebuilts",
    prebuiltVersion: "v1.2.0",
    platform: "linux",
    arch: "x64",
    name: "My Game",
    appVersion: "2.3.4",
    width: 1024,
    ...overrides,
  });

  it("downloads the release asset once, unpacks it and publishes the customized package", async () => {
    const base = await scratch();
    await webApp(base);
    const archive = await archiveOf(base, "linux");
    const downloads: string[] = [];
    const workspacePath = join(base, "workspace");
    await mkdir(workspacePath);
    const run = (name: string) =>
      runWorkflowTask(electronPrebuiltWorkflowTaskFactory(services(base, archive, downloads)), {
        workspacePath: join(workspacePath, name),
        inputs: inputs(base),
        artifacts,
        services: services(base, archive, downloads),
      });
    await mkdir(join(workspacePath, "first"));
    await mkdir(join(workspacePath, "second"));

    const first = await run("first");
    const output = String(first.outputs.output);
    expect((await stat(join(output, "My Game"))).isFile()).toBe(true);
    expect(await readConfig(join(output, "resources", "app"))).toMatchObject({ width: 1024 });
    expect(first.artifacts[0]).toMatchObject({ artifact: "electron-build", path: output });
    expect(downloads).toEqual([
      "https://github.com/owner/prebuilts/releases/download/v1.2.0/electron-linux-x64.tar.gz",
    ]);

    // A release tag does not change: the second build reuses the downloaded archive.
    await run("second");
    expect(downloads).toHaveLength(1);
  });

  it("applies a Windows prebuilt from a release", async () => {
    const base = await scratch();
    await webApp(base);
    const archive = await archiveOf(base, "win32");
    const downloads: string[] = [];
    const workspacePath = join(base, "workspace");
    await mkdir(workspacePath);

    const result = await runWorkflowTask(
      electronPrebuiltWorkflowTaskFactory(services(base, archive, downloads)),
      {
        workspacePath,
        inputs: inputs(base, { platform: "win32", arch: "x64" }),
        artifacts,
        services: services(base, archive, downloads),
      },
    );
    const identity = await readWindowsIdentity(join(String(result.outputs.output), "My Game.exe"));
    expect(identity.strings.ProductName).toBe("My Game");
    expect(downloads[0]).toContain("electron-windows-x64.tar.gz");
  });

  it("refuses a release asset made for another platform", async () => {
    const base = await scratch();
    await webApp(base);
    const archive = await archiveOf(base, "win32");
    const workspacePath = join(base, "workspace");
    await mkdir(workspacePath);
    await expect(
      runWorkflowTask(electronPrebuiltWorkflowTaskFactory(services(base, archive, [])), {
        workspacePath,
        inputs: inputs(base),
        artifacts,
        services: services(base, archive, []),
      }),
    ).rejects.toThrow("is for win32/x64, not linux/x64");
  });

  it("explains how to choose the prebuilt release", async () => {
    const base = await scratch();
    await webApp(base);
    await expect(
      runWorkflowTask(electronPrebuiltWorkflowTaskFactory(services(base, "", [])), {
        workspacePath: base,
        inputs: inputs(base, { prebuiltRepository: "", prebuiltVersion: "" }),
        artifacts,
        services: services(base, "", []),
      }),
    ).rejects.toThrow("Set 'prebuiltRepository'");
  });
});
