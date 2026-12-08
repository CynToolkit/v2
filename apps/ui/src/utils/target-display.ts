import type { ReleaseProducerTargetDefinition } from "@pipelab/shared";

type TargetLike = Pick<ReleaseProducerTargetDefinition, "id" | "label"> & {
  output?: { platform?: string; architecture?: string };
};

type TargetPlatform = "windows" | "macos" | "linux" | "web" | "android" | "ios";

const platformNames: Record<TargetPlatform, string> = {
  windows: "Windows",
  macos: "macOS",
  linux: "Linux",
  web: "Web",
  android: "Android",
  ios: "iOS",
};

const platformIcons: Record<TargetPlatform, string> = {
  windows: "mdi mdi-microsoft-windows",
  macos: "mdi mdi-apple",
  linux: "mdi mdi-linux",
  web: "mdi mdi-web",
  android: "mdi mdi-android",
  ios: "mdi mdi-apple-ios",
};

const platformAliases: Array<[string, TargetPlatform]> = [
  ["win", "windows"],
  ["mac", "macos"],
  ["darwin", "macos"],
  ["osx", "macos"],
  ["linux", "linux"],
  ["web", "web"],
  ["android", "android"],
  ["ios", "ios"],
];

const toPlatform = (value: string | undefined): TargetPlatform | undefined => {
  const lower = value?.toLowerCase();
  return lower ? platformAliases.find(([prefix]) => lower.startsWith(prefix))?.[1] : undefined;
};

/** The platform a build target produces: its declared output, else a word in its id. */
const targetPlatform = (target: TargetLike): TargetPlatform | undefined =>
  toPlatform(target.output?.platform) ??
  target.id
    .toLowerCase()
    .split("-")
    .map(toPlatform)
    .find((platform) => platform !== undefined);

const targetArchitecture = (target: TargetLike): string | undefined => {
  const declared = target.output?.architecture?.toLowerCase();
  const fromId = target.id
    .toLowerCase()
    .split("-")
    .find((part) => /^(x64|x86|arm64|arm|ia32)$/.test(part));
  return declared ?? fromId;
};

const architectureName = (architecture: string, platform: TargetPlatform) => {
  if (architecture === "arm64") return platform === "macos" ? "Apple Silicon" : "ARM64";
  if (architecture === "ia32") return "x86";
  return architecture === "arm" ? "ARM" : architecture;
};

/**
 * "Linux (x64)", "macOS (Apple Silicon)", "Web". A label a provider wrote on purpose is kept; only
 * a label that is just the target id, or an unrecognised platform, is rewritten or left as is.
 */
export const targetDisplayLabel = (target: TargetLike): string => {
  const platform = targetPlatform(target);
  if (!platform || target.label !== target.id) return target.label;
  const architecture = targetArchitecture(target);
  return architecture
    ? `${platformNames[platform]} (${architectureName(architecture, platform)})`
    : platformNames[platform];
};

/** Icon class of the target's platform; undefined when the platform is not recognised. */
export const targetIconClass = (target: TargetLike): string | undefined => {
  const platform = targetPlatform(target);
  return platform ? platformIcons[platform] : undefined;
};
