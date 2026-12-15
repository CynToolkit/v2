import type {
  ReleaseFieldOption,
  ReleaseProducerDescriptor,
  ReleaseSourceDescriptor,
  RendererProviderMetadata,
} from "@pipelab/shared";
import { constructProviderLogo } from "../provider-icons";
import { CONSTRUCT_EXPORT_TYPES, CONSTRUCT_EXPORTS } from "./export-types";
import type { ConstructTargets } from "./producer.types";

// Whatever is entered as the version is appended to the editor URL as-is; these only save typing.
export const constructVersionKeywords: ReleaseFieldOption[] = [
  { label: "latest", value: "latest" },
  { label: "beta", value: "beta" },
];

export const constructSourceDescriptor: ReleaseSourceDescriptor = {
  id: "@pipelab/plugin-construct/source",
  label: "Construct project",
  fields: [
    {
      key: "path",
      type: "file",
      label: "Project file",
      required: true,
      fileExtensions: ["c3p"],
      showInWizard: true,
    },
    {
      key: "profilePath",
      type: "select",
      label: "Browser profile",
      testable: true,
      reconnectable: true,
      description:
        "The profile is required: it holds the plugins (addons) installed in your Construct editor, and Pipelab exports with a copy of it. Pick a profile of Chrome, Edge, Brave, Opera, Vivaldi or another Chromium-based browser. Firefox and Safari profiles cannot be used.",
      required: true,
    },
    {
      key: "accountConnectionId",
      type: "connection",
      integration: "Construct Account",
      label: "Construct account",
      description:
        "Optional. Only needed to be sure the session is always signed in: Pipelab then signs in with this account instead of using the profile's. Without it, Pipelab is in the same state as the profile you picked, so that profile must stay signed in to Construct.",
      required: false,
    },
    {
      key: "version",
      type: "text",
      label: "Construct version",
      placeholder: "Empty: the project's saved release",
      options: constructVersionKeywords,
      required: false,
    },
  ],
  output: { kind: "project", technology: "construct", container: "file" },
  inspectable: true,
  createDefaultConfig: () => ({ path: "", profilePath: "", accountConnectionId: "", version: "" }),
};

/** One producer target per build of each Construct export type; the export table holds what differs. */
export const constructTargets: Array<ConstructTargets> = CONSTRUCT_EXPORT_TYPES.flatMap(
  (exportType) => {
    const { buildType, builds } = CONSTRUCT_EXPORTS[exportType];
    return builds.map(({ targetId, archiveSubdirectory, output }) => ({
      id: targetId,
      buildType,
      exportType,
      archiveSubdirectory,
      output,
      isAvailable: () => ({ available: true }),
    }));
  },
);

export const constructProducerDescriptor: ReleaseProducerDescriptor = {
  id: "@pipelab/plugin-construct/producer",
  label: "Construct",
  planning: { mode: "build" },
  outputStage: "export",
  accepts: { kind: "project", technology: "construct" },
  targets: constructTargets.map((target) => ({
    id: target.id,
    label: target.id,
    buildType: target.buildType,
    output: target.output,
    createDefaultConfig: () => ({}),
    isAvailable: target.isAvailable,
  })),
  createDefaultConfig: () => ({}),
};

export const constructMetadata = {
  id: "@pipelab/plugin-construct",
  packageName: "@pipelab/plugin-construct",
  name: "Construct",
  description: "Pipelab provider for exporting and packaging Construct 3 projects",
  icon: { type: "image", image: constructProviderLogo },
  isOfficial: true,
  integrations: [
    {
      name: "Browser Executable",
      fields: [
        {
          key: "path",
          label: "Browser Executable Path",
          type: "file",
          placeholder: "e.g., /usr/bin/google-chrome",
        },
      ],
    },
    {
      name: "Browser Profile",
      fields: [
        {
          key: "path",
          label: "Chrome profile directory",
          type: "directory",
          placeholder: "e.g., ~/.config/google-chrome",
        },
      ],
    },
    {
      name: "Construct Account",
      fields: [
        { key: "username", label: "Username", type: "text" },
        { key: "password", label: "Password", type: "password" },
      ],
      testable: true,
    },
  ],
  release: { sources: [constructSourceDescriptor], producers: [constructProducerDescriptor] },
} satisfies RendererProviderMetadata;
