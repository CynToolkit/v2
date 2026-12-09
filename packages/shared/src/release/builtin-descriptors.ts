import { CORE_WORKFLOW_TASKS } from "@pipelab/workflow-runtime/task-ids";
import type {
  ProviderReleaseDescriptor,
  ReleaseDestinationDescriptor,
  ReleaseProducerDescriptor,
  ReleaseSourceDescriptor,
} from "./types";

/** Catalog data of Pipelab's own Release contributions; their behavior lives in core-node. */
export const folderOutput = { kind: "files", container: "directory" } as const;
export const webFolderOutput = {
  kind: "application",
  platform: "web",
  container: "directory",
} as const;
export const bundleZipOutput = { kind: "files", container: "archive", format: "zip" } as const;

export const folderSourceDescriptor: ReleaseSourceDescriptor = {
  id: "@pipelab/core/source/folder",
  label: "Folder",
  fields: [{ key: "path", type: "directory", label: "Folder path", required: true }],
  output: folderOutput,
  createDefaultConfig: () => ({ path: "" }),
};

export const webFolderSourceDescriptor: ReleaseSourceDescriptor = {
  ...folderSourceDescriptor,
  id: "@pipelab/core/source/web-folder",
  label: "Web app folder",
  output: webFolderOutput,
};

export const zipSourceDescriptor = (
  id: string,
  label: string,
  output: ReleaseSourceDescriptor["output"],
): ReleaseSourceDescriptor => ({
  id,
  label,
  fields: [
    { key: "path", type: "file", label: "ZIP path", required: true, fileExtensions: ["zip"] },
  ],
  output,
  createDefaultConfig: () => ({ path: "" }),
});

export const genericZipSourceDescriptor = zipSourceDescriptor("@pipelab/core/source/zip", "ZIP", {
  kind: "files",
  container: "archive",
  format: "zip",
});
export const webZipSourceDescriptor = zipSourceDescriptor(
  "@pipelab/core/source/web-zip",
  "Web app ZIP",
  { kind: "application", platform: "web", container: "archive", format: "zip" },
);

export const folderDestinationDescriptor: ReleaseDestinationDescriptor = {
  id: "@pipelab/core/destination/folder",
  label: "Folder",
  icon: { type: "icon", icon: "mdi-folder-outline" },
  accepts: {},
  requiresBuild: true,
  fields: [],
  slotFields: [{ key: "outputDir", type: "directory", label: "Output folder", required: true }],
  createDefaultConfig: () => ({}),
};

export const zipDestinationDescriptor: ReleaseDestinationDescriptor = {
  id: "@pipelab/core/destination/zip",
  label: "ZIP",
  icon: { type: "icon", icon: "mdi-folder-zip-outline" },
  accepts: { container: ["directory", "archive"] },
  fields: [],
  slotFields: [
    {
      key: "outputPath",
      type: "file",
      label: "ZIP output path",
      required: true,
      fileExtensions: ["zip"],
      pathMode: "save",
    },
  ],
  createDefaultConfig: () => ({}),
};

/** Bundle config key that maps an input (see {@link bundleInputKey}) to the folder it is placed in. */
export const BUNDLE_PATHS_KEY = "paths";

/** Stable key of a bundle input, for example `electron:macos-x64`, or `source` for the project source. */
export const bundleInputKey = (
  ref:
    | { source: true }
    | { buildId: string; targetId: string }
    | { producerId: string; outputId: string },
): string =>
  "source" in ref
    ? "source"
    : "buildId" in ref
      ? `${ref.buildId}:${ref.targetId}`
      : `${ref.producerId}:${ref.outputId}`;

const hasReservedPathCharacter = (segment: string) =>
  [...segment].some((char) => char.charCodeAt(0) < 32 || '<>:"|?*'.includes(char));

/**
 * Normalizes the folder an input is placed in: `"/"`, `"."` and `""` are the bundle root, and a
 * leading slash is ignored. Returns undefined for a Windows drive or UNC path, a path containing
 * `..`, or one with characters a folder name cannot hold.
 */
export const normalizeBundlePath = (value: string): string | undefined => {
  const trimmed = value.trim().replace(/\\/g, "/");
  if (/^([A-Za-z]:|\/\/)/.test(trimmed)) return undefined;
  const segments = trimmed.split("/").filter((segment) => segment !== "" && segment !== ".");
  if (segments.some((segment) => segment === ".." || hasReservedPathCharacter(segment)))
    return undefined;
  return segments.join("/");
};

export const bundleProducerDescriptor: ReleaseProducerDescriptor = {
  id: "@pipelab/core/bundle",
  label: "Bundle",
  icon: { type: "icon", icon: "mdi-folder-zip-outline" },
  planning: { mode: "build" },
  inputs: "many",
  accepts: { kind: ["application", "files"], container: ["directory", "archive"] },
  targets: [
    {
      id: "zip",
      label: "ZIP archive",
      buildType: "bundle",
      output: bundleZipOutput,
      createDefaultConfig: () => ({}),
    },
    {
      id: "folder",
      label: "Folder",
      buildType: "bundle",
      // Keeps what every input has in common, such as the platform, so a bundle of builds for one
      // platform can still be read by a destination that needs that platform.
      transform: { changes: { container: "directory" }, remove: ["format"] },
      createDefaultConfig: () => ({}),
    },
  ],
  createDefaultConfig: () => ({}),
};

export const unzipProducerDescriptor: ReleaseProducerDescriptor = {
  id: "@pipelab/core/unzip",
  label: "Extract ZIP",
  planning: { mode: "automatic" },
  accepts: { container: "archive", format: "zip" },
  targets: [
    {
      id: "output",
      label: "Extracted files",
      transform: { changes: { container: "directory" }, remove: ["format"] },
      createDefaultConfig: () => ({}),
    },
  ],
  createDefaultConfig: () => ({}),
};

export const passthroughProducerDescriptor: ReleaseProducerDescriptor = {
  id: CORE_WORKFLOW_TASKS.passthrough,
  label: "Passthrough",
  planning: { mode: "automatic" },
  accepts: {},
  targets: [
    { id: "output", label: "Output", transform: { changes: {} }, createDefaultConfig: () => ({}) },
  ],
  createDefaultConfig: () => ({}),
};

export const builtInReleaseDescriptors: ProviderReleaseDescriptor = {
  sources: [
    folderSourceDescriptor,
    webFolderSourceDescriptor,
    genericZipSourceDescriptor,
    webZipSourceDescriptor,
  ],
  producers: [passthroughProducerDescriptor, unzipProducerDescriptor, bundleProducerDescriptor],
  destinations: [folderDestinationDescriptor, zipDestinationDescriptor],
};
