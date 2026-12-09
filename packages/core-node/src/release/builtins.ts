import {
  BUNDLE_PATHS_KEY,
  bundleInputKey,
  bundleProducerDescriptor,
  bundleZipOutput,
  deploymentFolderName,
  existingBuildProducerDescriptor,
  folderDestinationDescriptor,
  folderOutput,
  folderSourceDescriptor,
  genericZipSourceDescriptor,
  passthroughProducerDescriptor,
  unzipProducerDescriptor,
  webFolderOutput,
  webFolderSourceDescriptor,
  webZipSourceDescriptor,
  zipDestinationDescriptor,
  deploymentFolderPath,
  normalizeBundlePath,
  transformArtifactDescriptor,
  type CompiledArtifact,
  type ProviderReleaseDefinition,
  type ReleaseDestinationDefinition,
  type ReleaseProducerConfig,
  type ReleaseProducerDefinition,
  type ReleaseSourceDefinition,
  type ValidationIssue,
  type ReleaseSourceDescriptor,
} from "@pipelab/shared";
import { CORE_WORKFLOW_TASKS, type WorkflowStep } from "@pipelab/workflow-runtime";
import type { SlotTaskConfigSlot } from "./builtins.types";
export { CORE_WORKFLOW_TASKS } from "@pipelab/workflow-runtime";

/** Renames the slot's destination field to the task input it feeds; other slot config passes through. */
const slotTaskConfig = (
  slot: SlotTaskConfigSlot,
  field: string,
  input: string,
): Record<string, unknown> => {
  const { [field]: value, ...rest } = slot.config;
  return { ...rest, [input]: value };
};

const folderSource: ReleaseSourceDefinition = {
  ...folderSourceDescriptor,
  validate: (config) =>
    typeof config.path === "string" && config.path
      ? []
      : [
          {
            code: "folder.source.path.required",
            message: "A folder path is required.",
            severity: "error",
            path: "path",
          },
        ],
  compile: (config) => ({
    steps: [
      {
        id: "release-folder-source",
        uses: CORE_WORKFLOW_TASKS.copy,
        with: {
          from: config.path,
          to: "${{ variables.workspace }}/source",
          recursive: true,
          overwrite: true,
          cleanup: true,
        },
        artifacts: { output: { descriptor: folderOutput } },
      },
    ],
    artifact: {
      reference: { stepId: "release-folder-source", artifact: "output" },
      descriptor: folderOutput,
    },
  }),
};

const webFolderSource: ReleaseSourceDefinition = {
  ...folderSource,
  ...webFolderSourceDescriptor,
  compile: (config) => ({
    steps: [
      {
        id: "release-web-folder-source",
        uses: CORE_WORKFLOW_TASKS.copy,
        with: {
          from: config.path,
          to: "${{ variables.workspace }}/source",
          recursive: true,
          overwrite: true,
          cleanup: true,
        },
        artifacts: { output: { descriptor: webFolderOutput } },
      },
    ],
    artifact: {
      reference: { stepId: "release-web-folder-source", artifact: "output" },
      descriptor: webFolderOutput,
    },
  }),
};

const zipSource = (descriptor: ReleaseSourceDescriptor): ReleaseSourceDefinition => {
  const { id, output } = descriptor;
  return {
    ...descriptor,
    validate: (config) =>
      typeof config.path === "string" && config.path
        ? []
        : [
            {
              code: "zip.source.path.required",
              message: "A ZIP path is required.",
              severity: "error",
              path: "path",
            },
          ],
    compile: (config) => ({
      steps: [
        {
          id: `${id}-source`,
          uses: CORE_WORKFLOW_TASKS.copy,
          with: {
            from: config.path,
            to: "${{ variables.workspace }}/source.zip",
            overwrite: true,
          },
          artifacts: { output: { descriptor: output } },
        },
      ],
      artifact: { reference: { stepId: `${id}-source`, artifact: "output" }, descriptor: output },
    }),
  };
};

const genericZipSource = zipSource(genericZipSourceDescriptor);
const webZipSource = zipSource(webZipSourceDescriptor);

const folderDestination: ReleaseDestinationDefinition = {
  ...folderDestinationDescriptor,
  validate: (destination) =>
    destination.slots
      .map((slot, index) => ({ slot, index }))
      .filter(({ slot }) => slot.enabled && !String(slot.config.outputDir ?? "").trim())
      .map<ValidationIssue>(({ slot, index }) => {
        const name = slot.name?.trim() || `Deployment ${index + 1}`;
        return {
          code: "folder.output-dir.required",
          message: `An output folder is required for ${name}.`,
          params: { name },
          severity: "error" as const,
          path: `slots.${slot.id}.config.outputDir`,
        };
      }),
  compile: (artifact, destination, slot) => [
    {
      id: `release-folder-${destination.id}-${slot.id}`,
      uses: CORE_WORKFLOW_TASKS.copy,
      needs: [artifact.reference.stepId],
      artifactInputs: { from: artifact.reference },
      with: {
        recursive: true,
        overwrite: true,
        cleanup: true,
        ...slotTaskConfig(slot, "outputDir", "to"),
        to: deploymentFolderPath(
          String(slot.config.outputDir),
          deploymentFolderName(slot, destination.slots.indexOf(slot)),
        ),
      },
      delivery: { destinationId: destination.id, slotId: slot.id, artifact: artifact.reference },
    },
  ],
};

const zipDestination: ReleaseDestinationDefinition = {
  ...zipDestinationDescriptor,
  acceptsWhen: (artifact) =>
    artifact.container === "directory" || artifact.format === "zip"
      ? { accepted: true }
      : { accepted: false, reason: "A ZIP destination accepts folders and ZIP archives." },
  validate: (destination) =>
    destination.slots
      .map((slot, index) => ({ slot, index }))
      .filter(({ slot }) => slot.enabled && !String(slot.config.outputPath ?? "").trim())
      .map<ValidationIssue>(({ slot, index }) => {
        const name = slot.name?.trim() || `Deployment ${index + 1}`;
        return {
          code: "zip.output-path.required",
          message: `A ZIP output path is required for ${name}.`,
          params: { name },
          severity: "error" as const,
          path: `slots.${slot.id}.config.outputPath`,
        };
      }),
  compile: (artifact, destination, slot) =>
    artifact.descriptor.container === "archive"
      ? [
          {
            // An archive is already a ZIP, so the destination copies it rather than zipping it again.
            id: `release-zip-${destination.id}-${slot.id}`,
            uses: CORE_WORKFLOW_TASKS.copy,
            needs: [artifact.reference.stepId],
            artifactInputs: { from: artifact.reference },
            with: { overwrite: true, ...slotTaskConfig(slot, "outputPath", "to") },
            delivery: {
              destinationId: destination.id,
              slotId: slot.id,
              artifact: artifact.reference,
            },
          },
        ]
      : [
          {
            id: `release-zip-${destination.id}-${slot.id}`,
            uses: CORE_WORKFLOW_TASKS.zip,
            needs: [artifact.reference.stepId],
            artifactInputs: { from: artifact.reference },
            with: slotTaskConfig(slot, "outputPath", "to"),
            delivery: {
              destinationId: destination.id,
              slotId: slot.id,
              artifact: artifact.reference,
            },
          },
        ],
};

/**
 * Puts every input into one ZIP with one top-level folder per input, named by its label. Folder
 * inputs are copied into a staging folder; ZIP inputs (for nested bundles) are extracted into it.
 */
const isStringRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** The folder each input is placed in, as configured; an input without an entry uses its label. */
const bundleMountPaths = (config: ReleaseProducerConfig): Map<string, string | undefined> => {
  const configured = config.config[BUNDLE_PATHS_KEY];
  const mounts = new Map<string, string | undefined>();
  if (!isStringRecord(configured)) return mounts;
  for (const [key, value] of Object.entries(configured))
    mounts.set(key, typeof value === "string" ? normalizeBundlePath(value) : undefined);
  return mounts;
};

const bundleProducer: ReleaseProducerDefinition = {
  ...bundleProducerDescriptor,
  acceptsWhen: (artifact) =>
    artifact.container === "directory" || artifact.format === "zip"
      ? { accepted: true }
      : { accepted: false, reason: "A bundle accepts folders and ZIP archives." },
  validate: (config) => {
    const configured = config.config[BUNDLE_PATHS_KEY];
    if (configured === undefined) return [];
    if (!isStringRecord(configured))
      return [
        {
          code: "bundle.paths.invalid",
          message: "Bundle folders must map each input to a relative folder.",
          params: { path: "" },
          severity: "error",
          path: `config.${BUNDLE_PATHS_KEY}`,
        },
      ];
    const issues: ValidationIssue[] = [];
    const inputKeys = new Set((config.inputs ?? []).map((ref) => bundleInputKey(ref)));
    const used = new Map<string, string>();
    for (const [key, value] of Object.entries(configured)) {
      // Entries for inputs that were removed are ignored instead of blocking the plan.
      if (!inputKeys.has(key)) continue;
      const normalized = typeof value === "string" ? normalizeBundlePath(value) : undefined;
      const path = `config.${BUNDLE_PATHS_KEY}.${key}`;
      if (normalized === undefined) {
        issues.push({
          code: "bundle.paths.invalid",
          message: `The folder “${String(value)}” must be a relative path that stays inside the bundle.`,
          params: { path: String(value) },
          severity: "error",
          path,
        });
        continue;
      }
      if (used.has(normalized))
        issues.push({
          code: "bundle.paths.duplicate",
          message: `Two inputs of this bundle are placed in the same folder: “${normalized || "/"}”.`,
          params: { path: normalized || "/" },
          severity: "error",
          path,
        });
      used.set(normalized, key);
    }
    return issues;
  },
  compile: () => {
    throw new Error("A bundle consumes several inputs; it is compiled with compileMany.");
  },
  compileMany: (inputs, config) => {
    const stagingDir = `\${{ variables.workspace }}/${config.id}-staging`;
    const archivePath = `\${{ variables.workspace }}/${config.id}.zip`;
    const configured = bundleMountPaths(config);
    const mounts = inputs.map((input) => {
      const key = bundleInputKey(input.ref);
      if (configured.has(key) && configured.get(key) === undefined)
        throw new Error(`The folder configured for bundle input ${key} is not a valid path.`);
      return { input, path: configured.get(key) ?? input.label, placed: configured.has(key) };
    });
    // A folder at the bundle root is copied first, because copying into a folder clears it.
    const placed = mounts.some((mount) => mount.placed);
    const ordered = placed
      ? [...mounts].sort(
          (a, b) =>
            (a.path ? a.path.split("/").length : 0) - (b.path ? b.path.split("/").length : 0),
        )
      : mounts;
    const stageSteps: WorkflowStep[] = [];
    for (const { input, path } of ordered) {
      const stepId = `${config.id}-input-${input.label}`;
      const to = path ? `${stagingDir}/${path}` : stagingDir;
      // Placed inputs run one after the other, since a folder can hold several of them.
      const previous = placed && stageSteps.length ? [stageSteps[stageSteps.length - 1].id] : [];
      stageSteps.push(
        input.artifact.descriptor.container === "archive"
          ? {
              id: stepId,
              uses: CORE_WORKFLOW_TASKS.unzip,
              needs: [input.artifact.reference.stepId, ...previous],
              artifactInputs: { file: input.artifact.reference },
              with: { to },
            }
          : {
              id: stepId,
              uses: CORE_WORKFLOW_TASKS.copy,
              needs: [input.artifact.reference.stepId, ...previous],
              artifactInputs: { from: input.artifact.reference },
              with: { to, recursive: true, overwrite: true, cleanup: true },
            },
      );
    }
    const needs = stageSteps.map((step) => step.id);
    const folderWanted = config.targets.some((target) => target.id === "folder" && target.enabled);
    const zipWanted =
      !folderWanted || config.targets.some((target) => target.id === "zip" && target.enabled);
    const steps: WorkflowStep[] = [...stageSteps];
    const artifacts: Record<string, CompiledArtifact> = {};
    if (zipWanted) {
      const stepId = `${config.id}-output`;
      steps.push({
        id: stepId,
        uses: CORE_WORKFLOW_TASKS.zip,
        needs,
        with: { from: stagingDir, to: archivePath },
        artifacts: { output: { descriptor: bundleZipOutput } },
      });
      artifacts.zip = { reference: { stepId, artifact: "output" }, descriptor: bundleZipOutput };
    }
    if (folderWanted) {
      const stepId = `${config.id}-folder-output`;
      steps.push({
        id: stepId,
        uses: CORE_WORKFLOW_TASKS.passthrough,
        needs,
        with: { path: stagingDir },
        artifacts: { output: { descriptor: folderOutput } },
      });
      artifacts.folder = { reference: { stepId, artifact: "output" }, descriptor: folderOutput };
    }
    return { steps, artifacts };
  },
};

const unzipProducer: ReleaseProducerDefinition = {
  ...unzipProducerDescriptor,
  validate: () => [],
  compile: (input: CompiledArtifact, config) => {
    const descriptor = transformArtifactDescriptor(input.descriptor, {
      container: "directory",
      format: undefined,
    });
    const stepId = `${config.id}-output`;
    return {
      steps: [
        {
          id: stepId,
          uses: CORE_WORKFLOW_TASKS.unzip,
          needs: [input.reference.stepId],
          artifactInputs: { file: input.reference },
          artifacts: { output: { descriptor } },
        },
      ],
      artifacts: { output: { reference: { stepId, artifact: "output" }, descriptor } },
    };
  },
};

const passthroughProducer: ReleaseProducerDefinition = {
  ...passthroughProducerDescriptor,
  validate: () => [],
  compile: (input, config) => {
    const stepId = `${config.id}-output`;
    return {
      steps: [
        {
          id: stepId,
          uses: CORE_WORKFLOW_TASKS.passthrough,
          needs: [input.reference.stepId],
          artifactInputs: { path: input.reference },
          artifacts: { output: { descriptor: input.descriptor } },
        },
      ],
      artifacts: {
        output: { reference: { stepId, artifact: "output" }, descriptor: input.descriptor },
      },
    };
  },
};

/** Re-publishes the folder under each enabled target's platform and architecture. */
const existingBuildProducer: ReleaseProducerDefinition = {
  ...existingBuildProducerDescriptor,
  validate: () => [],
  compile: (input, config) => {
    const steps: WorkflowStep[] = [];
    const artifacts: Record<string, CompiledArtifact> = {};
    for (const target of config.targets.filter((item) => item.enabled)) {
      const descriptor = existingBuildProducerDescriptor.targets.find(
        (item) => item.id === target.id,
      )?.output;
      if (!descriptor) throw new Error(`Unknown existing build target: ${target.id}`);
      const stepId = `${config.id}-${target.id}`;
      steps.push({
        id: stepId,
        uses: CORE_WORKFLOW_TASKS.passthrough,
        needs: [input.reference.stepId],
        artifactInputs: { path: input.reference },
        artifacts: { output: { descriptor } },
      });
      artifacts[target.id] = { reference: { stepId, artifact: "output" }, descriptor };
    }
    return { steps, artifacts };
  },
};

export const builtInReleaseDefinitions: ProviderReleaseDefinition = {
  sources: [folderSource, webFolderSource, genericZipSource, webZipSource],
  producers: [passthroughProducer, unzipProducer, bundleProducer, existingBuildProducer],
  destinations: [folderDestination, zipDestination],
};
