import { pickLiteral } from "@pipelab/shared";
import type {
  DesktopTargetInputs,
  ReleaseProducerDescriptor,
  RendererProviderMetadata,
} from "@pipelab/shared";
import { electronProviderLogo } from "../provider-icons";

export const electronTargetInputs = (targetId: string): DesktopTargetInputs => {
  const [target, arch] = targetId.split("-");
  const platform = target === "windows" ? "win32" : target === "macos" ? "darwin" : "linux";
  const supportedArch = pickLiteral(["x64", "arm64"], arch);
  if (!supportedArch) throw new Error(`Unsupported Electron target: ${targetId}`);
  return { platform, arch: supportedArch };
};

export const electronTargetDescriptor = (id: string) => {
  const inputs = electronTargetInputs(id);
  return {
    kind: "application" as const,
    technology: "electron",
    platform:
      inputs.platform === "win32" ? "windows" : inputs.platform === "darwin" ? "macos" : "linux",
    architecture: inputs.arch,
    container: "directory" as const,
  };
};

export const electronProducerDescriptor: ReleaseProducerDescriptor = {
  id: "@pipelab/plugin-electron/producer",
  label: "Electron",
  planning: { mode: "build" },
  supportsBeforeBuildHooks: true,
  accepts: { kind: "application", platform: "web", container: "directory" },
  targets: [
    "windows-x64",
    "windows-arm64",
    "linux-x64",
    "linux-arm64",
    "macos-x64",
    "macos-arm64",
  ].map((id) => ({
    id,
    label: id,
    buildType: "desktop",
    output: electronTargetDescriptor(id),
    createDefaultConfig: () => ({}),
  })),
  createDefaultConfig: () => ({}),
};

/**
 * Puts the web app into a prebuilt Electron package published as a GitHub release asset, the same
 * for every project, and makes it the project's own without running Electron Forge. Hidden from
 * the build picker: it is written into the workflow with the repository and release to use. No
 * target needs a particular host.
 */
export const electronPrebuiltProducerDescriptor: ReleaseProducerDescriptor = {
  id: "@pipelab/plugin-electron/prebuilt",
  label: "Electron (prebuilt)",
  description:
    "Places the web app and settings into a prebuilt Electron package from a GitHub release instead of building one.",
  hidden: true,
  planning: { mode: "build" },
  accepts: { kind: "application", platform: "web", container: "directory" },
  targets: [
    "windows-x64",
    "windows-arm64",
    "linux-x64",
    "linux-arm64",
    "macos-x64",
    "macos-arm64",
  ].map((id) => ({
    id,
    label: id,
    buildType: "desktop",
    output: electronTargetDescriptor(id),
    createDefaultConfig: () => ({}),
  })),
  createDefaultConfig: () => ({}),
};

export const electronMetadata = {
  id: "@pipelab/plugin-electron",
  packageName: "@pipelab/plugin-electron",
  name: "Electron",
  description: "Pipelab provider for packaging apps with Electron",
  icon: { type: "image", image: electronProviderLogo },
  isOfficial: true,
  release: { producers: [electronProducerDescriptor, electronPrebuiltProducerDescriptor] },
} satisfies RendererProviderMetadata;
