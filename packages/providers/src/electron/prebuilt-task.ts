import { chmod, mkdir, mkdtemp, rename, rm, stat } from "node:fs/promises";
import { join } from "node:path";
import * as v from "valibot";
import { outFolderName } from "@pipelab/constants";
import { downloadFile, extractTarGz } from "@pipelab/plugin-core";
import type { WorkflowTask } from "@pipelab/workflow-runtime";
import { patchExecutableWithGpupatch } from "./gpupatch";
import { electronInputsSchema, type ElectronWorkflowTaskServices } from "./package-v2";
import { electronPrebuiltPhases } from "./phases";
import {
  customizePrebuilt,
  locatePrebuilt,
  prebuiltAssetName,
  prebuiltAssetUrl,
  type CustomizedPrebuilt,
  type PrebuiltLocation,
} from "./prebuilt";
import { defaultElectronConfig } from "./utils";

export const ELECTRON_PREBUILT_TASK_ID = "@pipelab/plugin-electron/electron:prebuilt:v1";

/** Build settings that say which prebuilt release to use: `owner/name` and a release tag. */
export const PREBUILT_REPOSITORY_KEY = "prebuiltRepository";
export const PREBUILT_VERSION_KEY = "prebuiltVersion";

const PLATFORM_NAME: Record<string, string> = { win32: "windows", darwin: "macos", linux: "linux" };

const fileExists = (path: string) =>
  stat(path).then(
    () => true,
    () => false,
  );

/** Downloads a release asset once; a release tag does not change, so the copy is kept. */
const cachedAsset = async (
  services: ElectronWorkflowTaskServices,
  repository: string,
  version: string,
  targetId: string,
  signal: AbortSignal,
  log: (...args: unknown[]) => void,
) => {
  const url = prebuiltAssetUrl(repository, version, targetId);
  const folder = services.context.getThirdPartyPath(
    "electron-prebuilt",
    repository.replace("/", "__"),
    version,
  );
  const archive = join(folder, prebuiltAssetName(targetId));
  if (await fileExists(archive)) {
    log(`Using the cached prebuilt ${archive}`);
    return archive;
  }
  await mkdir(folder, { recursive: true });
  const temporary = await mkdtemp(join(folder, ".download-"));
  try {
    log("Downloading the prebuilt from", url);
    const partial = join(temporary, prebuiltAssetName(targetId));
    await (
      services.downloadPrebuilt ?? ((from, to, abort) => downloadFile(from, to, undefined, abort))
    )(url, partial, signal);
    signal.throwIfAborted();
    await rename(partial, archive);
  } finally {
    await rm(temporary, { recursive: true, force: true });
  }
  return archive;
};

export const electronPrebuiltWorkflowTaskFactory =
  (services: ElectronWorkflowTaskServices): WorkflowTask<ElectronWorkflowTaskServices> =>
  async (task) => {
    const { phase } = task.withPhases(electronPrebuiltPhases);
    const appFolder = task.inputs["input-folder"];
    if (typeof appFolder !== "string" || !appFolder)
      throw new Error("The prebuilt Electron build needs the web app folder to run.");
    const repository = task.inputs[PREBUILT_REPOSITORY_KEY];
    const version = task.inputs[PREBUILT_VERSION_KEY];
    if (typeof repository !== "string" || !repository || typeof version !== "string" || !version)
      throw new Error(
        `Set '${PREBUILT_REPOSITORY_KEY}' (a GitHub repository, owner/name) and '${PREBUILT_VERSION_KEY}' (a release tag) in this build's settings.`,
      );
    const platform = typeof task.inputs.platform === "string" ? task.inputs.platform : "";
    const arch = typeof task.inputs.arch === "string" ? task.inputs.arch : "";
    const targetId = `${PLATFORM_NAME[platform] ?? platform}-${arch}`;
    const settings = { ...defaultElectronConfig, ...v.parse(electronInputsSchema, task.inputs) };

    const staged = join(task.workspace.root, "out", outFolderName(settings.name, platform, arch));
    let location: PrebuiltLocation | undefined;
    await phase("prepare", async ({ success }) => {
      const archive = await cachedAsset(
        services,
        repository,
        version,
        targetId,
        task.signal,
        task.log,
      );
      await rm(staged, { recursive: true, force: true });
      await extractTarGz(archive, staged);
      location = await locatePrebuilt(staged);
      if (location.manifest.platform !== platform || location.manifest.arch !== arch)
        throw new Error(
          `The prebuilt ${targetId} is for ${location.manifest.platform}/${location.manifest.arch}, not ${platform}/${arch}.`,
        );
      return success(`Unpacked prebuilt ${location.manifest.version}`);
    });
    if (!location) throw new Error("The prebuilt could not be located.");
    const located = location;

    let result: CustomizedPrebuilt | undefined;
    await phase("apply", async ({ success }) => {
      result = await customizePrebuilt({
        location: located,
        appFolder,
        settings: { ...settings },
        log: task.log,
      });
      return success("Applied the app and settings");
    });
    if (!result) throw new Error("The prebuilt could not be customized.");
    const customized = result;

    await phase("patch", async ({ skip, success }) => {
      if (settings.patchExecutable !== true) return skip("Executable patching is disabled");
      if (platform !== "win32") return skip("Executable patching is only supported on Windows");
      await patchExecutableWithGpupatch(customized.binary, "win32", {
        context: services.context,
        log: task.log,
        abortSignal: task.signal,
      });
      return success("Executable patched");
    });

    // The prebuilt keeps its modes in the archive; keep the binary runnable if a host dropped them.
    if (platform === "linux") await chmod(customized.binary, 0o755);
    task.setArtifact("electron-build", customized.folder);
    return { output: customized.folder };
  };

export const electronPrebuiltWorkflowTaskFactories = {
  [ELECTRON_PREBUILT_TASK_ID]: electronPrebuiltWorkflowTaskFactory,
};
