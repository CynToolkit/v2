import type { IconType, ReleaseCatalogSource } from "@pipelab/shared";

/** Provider metadata is matched by package name, e.g. `@pipelab/plugin-steam/destination`. */
interface IconProvider {
  packageName: string;
  icon?: IconType;
}

export const providerIconClass = (
  icon: IconType | undefined,
  fallback = "mdi mdi-puzzle-outline",
) => {
  if (icon?.type !== "icon") return fallback;
  if (icon.icon.includes("mdi ") || icon.icon.includes("pi ")) return icon.icon;
  if (icon.icon.startsWith("pi-")) return `pi ${icon.icon}`;
  return `mdi ${icon.icon}`;
};

export const providerIconImage = (icon?: IconType) =>
  icon?.type === "image" ? icon.image : undefined;

/** The provider that owns a source, destination or integration id (its package name, or one of its sub-ids). */
export const providerOwning = <TProvider extends { packageName: string }>(
  providers: readonly TProvider[],
  id: string,
): TProvider | undefined =>
  providers.find(
    (provider) => id === provider.packageName || id.startsWith(`${provider.packageName}/`),
  );

export const providerMetadataIcon = (providers: IconProvider[], id: string) =>
  providerOwning(providers, id)?.icon;

export const destinationIcon = (providers: IconProvider[], id: string, icon?: IconType) =>
  icon || providerMetadataIcon(providers, id);

export const sourceIcon = (providers: IconProvider[], source?: ReleaseCatalogSource) => {
  if (!source) return undefined;
  if (source.icon?.type === "image") return source.icon;
  const icon = providerMetadataIcon(providers, source.id);
  if (icon) return icon;
  if (source.icon) return source.icon;
  const file = source.fields?.find((field) => field.type === "file");
  if (file?.fileExtensions?.includes("c3p")) return { type: "icon", icon: "pi pi-clone" } as const;
  if (source.output.technology === "godot") return { type: "icon", icon: "pi pi-gamepad" } as const;
  if (source.output.platform === "web") return { type: "icon", icon: "pi pi-globe" } as const;
  if (file?.fileExtensions?.includes("zip")) return { type: "icon", icon: "pi pi-file" } as const;
  return { type: "icon", icon: "pi pi-folder" } as const;
};

const CORE_TASK_ICONS: ReadonlyArray<readonly [string, string]> = [
  ["@pipelab/core/preflight", "mdi-clipboard-check-outline"],
  ["@pipelab/core/passthrough", "mdi-package-variant-closed"],
  ["@pipelab/core/archive/", "mdi-folder-zip-outline"],
  ["@pipelab/core/fs/copy", "mdi-content-copy"],
  ["@pipelab/core/release/", "mdi-console-line"],
];

/** An icon for a step that no provider owns, so every step in a run's list has one. */
export const coreTaskIcon = (uses: string | undefined): IconType => ({
  type: "icon",
  icon: CORE_TASK_ICONS.find(([prefix]) => uses?.startsWith(prefix))?.[1] ?? "mdi-cog-outline",
});
