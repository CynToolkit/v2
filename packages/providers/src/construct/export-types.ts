import type { ArtifactDescriptor } from "@pipelab/shared";

/** Construct export types, kept apart from the editor automation so metadata can name them. */
export const CONSTRUCT_EXPORT_TYPES = ["web", "webview2", "wkwebview", "cef"] as const;
export type ConstructExportType = (typeof CONSTRUCT_EXPORT_TYPES)[number];

/**
 * One build an export type yields: the export either is a single build, or holds one self-contained
 * folder per architecture side by side, and each of those folders is a build of its own.
 */
export interface ConstructExportBuild {
  /** Id of the producer target that publishes this build. */
  targetId: string;
  /** Folder of the unzipped export that holds this build. Omitted when the whole export is the build. */
  archiveSubdirectory?: string;
  /** Descriptor of the published build. */
  output: ArtifactDescriptor;
}

/**
 * Everything that varies between Construct's export types. The editor automation reads `label` and
 * `itemText`; the producer declares one target per entry of `builds`. All builds of an export type
 * come from one editor export, which is the slow part. A new Construct export type is one more
 * entry here.
 */
export interface ConstructExportDefinition {
  /** Name of the export type as Pipelab shows it. */
  label: string;
  /** Matches the export type's entry in Construct's Export menu. */
  itemText: string | RegExp;
  buildType: "web" | "desktop";
  builds: ConstructExportBuild[];
}

/**
 * The architecture folders Construct's desktop exports contain, with the architecture each one is
 * as Node (and so the planning host) names it.
 */
const architectureBuilds = (
  technology: string,
  platform: string,
  folders: Array<{ folder: string; architecture: string }>,
): ConstructExportBuild[] =>
  folders.map(({ folder, architecture }) => ({
    targetId: `${technology}-${platform}-${architecture}`,
    archiveSubdirectory: folder,
    output: { kind: "application", technology, platform, architecture, container: "directory" },
  }));

export const CONSTRUCT_EXPORTS: Record<ConstructExportType, ConstructExportDefinition> = {
  web: {
    label: "Web (HTML5)",
    itemText: "Web (HTML5)",
    buildType: "web",
    builds: [
      {
        targetId: "web",
        output: {
          kind: "application",
          technology: "construct",
          platform: "web",
          container: "directory",
        },
      },
    ],
  },
  webview2: {
    label: "Windows (WebView2)",
    itemText: /WebView2/,
    buildType: "desktop",
    // Older Construct releases do not export `arm64`; their target fails with a missing folder error.
    builds: architectureBuilds("webview2", "windows", [
      { folder: "x64", architecture: "x64" },
      { folder: "arm64", architecture: "arm64" },
      { folder: "x86", architecture: "ia32" },
    ]),
  },
  wkwebview: {
    label: "macOS (WKWebView)",
    itemText: /WKWebView/,
    buildType: "desktop",
    // One universal `.app`; the architecture only picks it as the default for Apple Silicon hosts.
    builds: [
      {
        targetId: "wkwebview-macos-arm64",
        output: {
          kind: "application",
          technology: "wkwebview",
          platform: "macos",
          architecture: "arm64",
          container: "directory",
        },
      },
    ],
  },
  cef: {
    label: "Linux (CEF)",
    itemText: /CEF/,
    buildType: "desktop",
    builds: architectureBuilds("cef", "linux", [
      { folder: "x64", architecture: "x64" },
      { folder: "arm64", architecture: "arm64" },
      { folder: "arm", architecture: "arm" },
    ]),
  },
};
