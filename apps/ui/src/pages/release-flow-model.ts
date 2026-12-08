import { availabilityText, validationIssueText } from "../utils/validation-issue-text";
import { toRaw } from "vue";
import { targetDisplayLabel, targetIconClass } from "../utils/target-display";
import {
  BUNDLE_PATHS_KEY,
  plannedUsedTargetKeys,
  usedTargetKeys,
  applyArtifactDescriptorTransform,
  commonArtifactDescriptor,
  deploymentFolderName,
  deploymentFolderPath,
  matchesArtifact,
  type ArtifactDescriptor,
  type Availability,
  type ArtifactRef,
  type ReleaseBuildProfileConfig,
  type ReleaseCatalog,
  type ReleaseConfig,
  type Connection,
  type ReleaseOutputRef,
  type ReleasePlan,
  type ReleaseDestinationSlot,
  type ReleaseCatalogTarget,
  type ProducerInspection,
  type ValidationIssue,
  type ReleaseFieldDefinition,
} from "@pipelab/shared";
import {
  releaseWorkflowConnectionAliases,
  suggestWorkflowConnectionAlias,
} from "../utils/release-connection-bindings";
import type {
  ReleaseOutputOwnerRefSource,
  ReleaseOutputOwnerRefBuild,
  OutputReferenceChangeActionSourceProvider,
  OutputReferenceChangeActionBuildRemove,
  DashboardShipIntentActionOptions,
  ApplyProducerInspectionOptions,
} from "./release-flow-model.types";

export { invalidEnvironmentBindingPaths } from "../utils/environment-bindings";
export { shouldInspectReleaseProviderConfig } from "@pipelab/shared";

export interface ReleaseOutputOption {
  value: string;
  label: string;
  /** Icon class of the output's platform; unset for the source. */
  icon?: string;
  /** The platform part alone, e.g. "Linux (x64)"; unset for the source. */
  targetLabel?: string;
  ref: ReleaseOutputRef;
}

export type ReleaseTranslate = (key: string, params?: Record<string, unknown>) => string;

export type ReleaseOutputOwnerRef = ReleaseOutputOwnerRefSource | ReleaseOutputOwnerRefBuild;

export interface OutputReferenceConsumer {
  kind: "build" | "destination-slot";
  ownerId: string;
  label: string;
  path: string;
}

export type OutputReferenceChangeAction =
  | OutputReferenceChangeActionSourceProvider
  | OutputReferenceChangeActionBuildRemove;

export const suggestMissingConnectionAliases = (
  values: Record<string, unknown>,
  fields: ReleaseFieldDefinition[] | undefined,
  usedAliases: Set<string>,
) => {
  for (const field of fields || []) {
    if (field.type !== "connection" || field.required === false) continue;
    const current = values[field.key];
    if (typeof current === "string" && current.trim()) continue;
    const alias = suggestWorkflowConnectionAlias(field.label || field.key, [...usedAliases]);
    values[field.key] = alias;
    usedAliases.add(alias);
  }
};

export const createReleaseSourceConfig = (
  flow: ReleaseConfig,
  source: ReleaseCatalog["sources"][number],
  catalog: ReleaseCatalog,
) => {
  const config = structuredClone(toRaw(source.defaultConfig));
  const usedAliases = new Set(releaseWorkflowConnectionAliases(flow, catalog));
  suggestMissingConnectionAliases(config, source.fields, usedAliases);
  return config;
};

export interface CompatibleBuildCandidate {
  type: string;
  engine: string;
  target: string;
  typeLabel: string;
  engineLabel: string;
  targetLabel: string;
}

export const buildInputSelectionMode = (
  options: ReleaseOutputOption[],
  inputIssues: ValidationIssue[] = [],
) =>
  options.length === 0
    ? "missing"
    : options.length === 1 && inputIssues.length === 0
      ? "hidden"
      : "select";

export const buildInputControlVisible = (
  options: ReleaseOutputOption[],
  inputIssues: ValidationIssue[],
  selectedInput?: ReleaseOutputRef,
) =>
  buildInputSelectionMode(options, inputIssues) !== "hidden" ||
  Boolean(
    selectedInput &&
    !options.some((option) => option.value === releaseOutputRefValue(selectedInput)),
  );

export const appendReleaseDestinationInstance = (
  flow: ReleaseConfig,
  definition: ReleaseCatalog["destinations"][number],
  createId: () => string,
  catalog?: ReleaseCatalog,
) => {
  const usedAliases = new Set(catalog ? releaseWorkflowConnectionAliases(flow, catalog) : []);
  const destination: ReleaseConfig["destinations"][number] = {
    id: createId(),
    provider: definition.id,
    enabled: true,
    config: structuredClone(toRaw(definition.defaultConfig)),
    slots: [
      {
        id: createId(),
        enabled: true,
        config: {},
      },
    ],
  };
  suggestMissingConnectionAliases(destination.config, definition.fields, usedAliases);
  for (const slot of destination.slots)
    suggestMissingConnectionAliases(slot.config, definition.slotFields, usedAliases);
  flow.destinations.push(destination);
  return destination;
};

export const releaseOutputRefValue = (ref?: ReleaseOutputRef) =>
  ref ? ("source" in ref ? "source" : `${ref.buildId}:${ref.targetId}`) : "";

export const compatibleBuildInputLabel = (
  options: ReleaseOutputOption[],
  selectedInput?: ReleaseOutputRef,
) => {
  if (selectedInput) {
    return options.find((option) => option.value === releaseOutputRefValue(selectedInput))?.label;
  }
  return options.length === 1 ? options[0].label : undefined;
};

export const missingRequiredFieldIssues = (
  config: ReleaseConfig,
  catalog: ReleaseCatalog,
  plan?: ReleasePlan,
  translate?: ReleaseTranslate,
) => {
  const issues: ValidationIssue[] = [];
  const hasConfiguredValue = (value: unknown): boolean => {
    if (value === null || value === undefined) return false;
    if (typeof value === "string") return value.trim().length > 0;
    if (Array.isArray(value)) return value.some(hasConfiguredValue);
    if (typeof value === "object") return Object.values(value).some(hasConfiguredValue);
    return true;
  };
  const addMissingFields = (
    fields: ReleaseCatalog["sources"][number]["fields"],
    values: Record<string, unknown>,
    prefix: string,
  ) => {
    for (const field of fields || []) {
      if (!field.required) continue;
      if (hasConfiguredValue(values[field.key])) continue;
      issues.push({
        code: "release.field.required",
        message: translate
          ? translate("release-flow.required-field", { label: field.label })
          : `${field.label} is required.`,
        params: { label: field.label },
        severity: "error",
        path: `${prefix}.${field.key}`,
      });
    }
  };

  const source = catalog.sources.find((candidate) => candidate.id === config.source.provider);
  if (source) addMissingFields(source.fields, config.source.config, "source.config");

  // The plan knows implicitly wired inputs; without one, fall back to what the configuration names.
  const usedTargets = plan ? plannedUsedTargetKeys(plan) : usedTargetKeys(config);
  config.builds.forEach((build, buildIndex) => {
    // A build nothing reads does not run, so it cannot block.
    if (!build.targets.some((target) => usedTargets.has(`${build.id}:${target.id}`))) return;
    const producer = catalog.producers.find((candidate) => candidate.id === build.engine);
    if (!producer) return;
    addMissingFields(producer.fields, build.config, `builds.${buildIndex}.config`);
    build.targets.forEach((target, targetIndex) => {
      if (!usedTargets.has(`${build.id}:${target.id}`)) return;
      const definition = producer.targets.find((candidate) => candidate.id === target.id);
      if (definition)
        addMissingFields(
          definition.fields,
          target.config,
          `builds.${buildIndex}.targets.${targetIndex}.config`,
        );
    });
  });

  config.destinations.forEach((destination, destinationIndex) => {
    if (!destination.enabled) return;
    const definition = catalog.destinations.find(
      (candidate) => candidate.id === destination.provider,
    );
    if (!definition) return;
    addMissingFields(
      definition.fields,
      destination.config,
      `destinations.${destinationIndex}.config`,
    );
    destination.slots.forEach((slot, slotIndex) => {
      if (!slot.enabled) return;
      addMissingFields(
        definition.slotFields,
        slot.config,
        `destinations.${destinationIndex}.slots.${slotIndex}.config`,
      );
    });
  });
  return issues;
};

export const selectBuildInput = (
  build: ReleaseBuildProfileConfig,
  options: ReleaseOutputOption[],
  value: string,
) => {
  const output = options.find((candidate) => candidate.value === value);
  if (output) build.input = output.ref;
};

export type SlotDestinationDefinition = ReleaseCatalog["destinations"][number];

/**
 * Outputs a deployment slot of this destination may read. A destination that requires a build
 * cannot read the raw source, so the source output is never offered to its slots.
 */
export const slotOutputOptionsFor = (
  destination: SlotDestinationDefinition | undefined,
  options: ReleaseOutputOption[],
): ReleaseOutputOption[] =>
  destination?.requiresBuild ? options.filter((option) => !("source" in option.ref)) : options;

export const selectSlotOutput = (
  slot: ReleaseDestinationSlot,
  destination: SlotDestinationDefinition | undefined,
  options: ReleaseOutputOption[],
  value: string,
) => {
  const output = slotOutputOptionsFor(destination, options).find(
    (candidate) => candidate.value === value,
  );
  if (output) slot.input = output.ref;
};

export const createSerializedTaskQueue = (task: () => Promise<void>) => {
  let requested = false;
  let active: Promise<void> | undefined;

  const request = () => {
    requested = true;
    if (active) return active;
    active = (async () => {
      while (requested) {
        requested = false;
        await task();
      }
    })().finally(() => {
      active = undefined;
    });
    return active;
  };

  return request;
};

export const runAfterSuccessfulSave = async <T>(
  save: () => Promise<void>,
  run: () => Promise<T>,
) => {
  await save();
  return run();
};

export const buildEnginesFor = (catalog: ReleaseCatalog, type: string) =>
  catalog.producers.filter(
    (producer) =>
      !producer.hidden &&
      producer.planning.mode === "build" &&
      producer.targets.some((target) => target.buildType === type),
  );

export const buildTargetsFor = (catalog: ReleaseCatalog, engine: string, type: string) =>
  catalog.producers
    .find((producer) => producer.id === engine)
    ?.targets.filter((target) => target.buildType === type) ?? [];

export const buildTargetIsAvailable = (target: ReleaseCatalogTarget) =>
  target.availabilityStatus !== "unknown" && target.availability?.available !== false;

export const buildTargetAvailabilityReason = (
  target: ReleaseCatalogTarget,
  translate?: ReleaseTranslate,
) =>
  target.availabilityStatus === "unknown"
    ? translate
      ? translate("release-flow.requires-agent")
      : "Requires agent to check availability."
    : target.availability?.available === false
      ? availabilityText(target.availability, (key, params) => translate?.(key, params) ?? key) ||
        (translate ? translate("release-flow.unavailable-device") : "Unavailable on this device.")
      : undefined;

export const buildProfileSummary = (catalog: ReleaseCatalog, build: ReleaseBuildProfileConfig) => {
  const producer = catalog.producers.find((candidate) => candidate.id === build.engine);
  const targets = producer?.targets
    .filter((target) => target.buildType === build.type)
    .filter((target) => build.targets.some((selected) => selected.id === target.id))
    .map(targetDisplayLabel);
  return {
    engineLabel: producer?.label || build.engine,
    targetLabels: targets || [],
  };
};

export const createBuildProfile = (
  catalog: ReleaseCatalog,
  type: string,
  engine: string,
  id: string,
  preferredTargets?: string[],
  existingAliases: string[] = [],
): ReleaseBuildProfileConfig | undefined => {
  const producer = buildEnginesFor(catalog, type).find((candidate) => candidate.id === engine);
  if (!producer) return undefined;
  const usedAliases = new Set(existingAliases);
  const config = { ...producer.defaultConfig };
  suggestMissingConnectionAliases(config, producer.fields, usedAliases);
  const targets = buildTargetsFor(catalog, engine, type);
  return {
    id,
    type,
    engine,
    config,
    targets: targets.map((target) => {
      const targetConfig = { ...target.defaultConfig };
      if (preferredTargets?.includes(target.id) && buildTargetIsAvailable(target))
        suggestMissingConnectionAliases(targetConfig, target.fields, usedAliases);
      return { id: target.id, config: targetConfig };
    }),
  };
};

export const isManyInputEngine = (catalog: ReleaseCatalog, engine: string) =>
  catalog.producers.find((producer) => producer.id === engine)?.inputs === "many";

/** Creates a multi-input build with an empty, ordered input list. Single-input engines return undefined. */
export const createBundleBuild = (
  catalog: ReleaseCatalog,
  type: string,
  engine: string,
  id: string,
  preferredTargets?: string[],
  existingAliases: string[] = [],
): ReleaseBuildProfileConfig | undefined => {
  if (!isManyInputEngine(catalog, engine)) return undefined;
  const build = createBuildProfile(catalog, type, engine, id, preferredTargets, existingAliases);
  return build && { ...build, inputs: [] };
};

/** True when the build has an explicit single input or at least one explicit multi-input ref. */
export const buildUsesExplicitInput = (build: ReleaseBuildProfileConfig) =>
  Boolean(build.input || build.inputs?.length);

/**
 * Adds the build a compatible-build probe suggested and routes the deployment slot to its target.
 * Returns false, leaving the workflow untouched, when the slot or target is no longer available.
 */
export const addCompatibleBuild = (
  config: ReleaseConfig,
  catalog: ReleaseCatalog,
  destinationId: string,
  slotId: string,
  choice: CompatibleBuildCandidate,
  createId: () => string,
): boolean => {
  const slot = config.destinations
    .find((destination) => destination.id === destinationId)
    ?.slots.find((candidate) => candidate.id === slotId);
  if (!slot || isManyInputEngine(catalog, choice.engine)) return false;
  const target = buildTargetsFor(catalog, choice.engine, choice.type).find(
    (candidate) => candidate.id === choice.target,
  );
  if (!target || !buildTargetIsAvailable(target)) return false;
  const build = createBuildProfile(
    catalog,
    choice.type,
    choice.engine,
    createId(),
    [choice.target],
    releaseWorkflowConnectionAliases(config, catalog),
  );
  if (!build) return false;
  config.builds.push(build);
  slot.input = { buildId: build.id, targetId: choice.target };
  return true;
};

/**
 * Inserts a copy of a build right after it, with fresh IDs for the build and its hooks, and
 * returns the copy. Deployments that read the original are not moved to the copy.
 */
export const duplicateBuildProfile = (
  config: ReleaseConfig,
  id: string,
  copyId: string,
  label: string,
  hookId: () => string,
): ReleaseBuildProfileConfig | undefined => {
  const index = config.builds.findIndex((build) => build.id === id);
  if (index < 0) return undefined;
  const source = config.builds[index]!;
  // JSON round trip: the build may be a reactive proxy, which structuredClone rejects.
  const copy: ReleaseBuildProfileConfig = {
    ...JSON.parse(JSON.stringify(source)),
    id: copyId,
    name: `${source.name?.trim() || label} copy`,
  };
  if (copy.beforeBuild)
    copy.beforeBuild = copy.beforeBuild.map((hook) => ({ ...hook, id: hookId() }));
  if (copy.afterBuild) copy.afterBuild = copy.afterBuild.map((hook) => ({ ...hook, id: hookId() }));
  config.builds.splice(index + 1, 0, copy);
  return copy;
};

export const removeBuildProfile = (config: ReleaseConfig, id: string): boolean => {
  const nextBuilds = config.builds.filter((build) => build.id !== id);
  if (nextBuilds.length === config.builds.length) return false;
  config.builds = nextBuilds;
  return true;
};

const buildInputRefs = (build: ReleaseBuildProfileConfig) => [
  ...(build.input ? [build.input] : []),
  ...(build.inputs ?? []),
];

/** True when `consumerId` reaches `producerId` through its explicit inputs, directly or transitively. */
const consumesBuild = (
  config: ReleaseConfig,
  consumerId: string,
  producerId: string,
  seen = new Set<string>(),
): boolean => {
  if (seen.has(consumerId)) return false;
  seen.add(consumerId);
  const consumer = config.builds.find((build) => build.id === consumerId);
  if (!consumer) return false;
  return buildInputRefs(consumer).some(
    (ref) =>
      !("source" in ref) &&
      (ref.buildId === producerId || consumesBuild(config, ref.buildId, producerId, seen)),
  );
};

/** Resolves the descriptor an output will have, from explicit output or a single-input transform. */
const commonInputDescriptor = (descriptors: Array<ArtifactDescriptor | undefined>) =>
  descriptors.every((descriptor) => descriptor !== undefined)
    ? commonArtifactDescriptor(descriptors)
    : undefined;

export const outputDescriptor = (
  config: ReleaseConfig,
  catalog: ReleaseCatalog,
  ref: ReleaseOutputRef,
  visiting: Set<string>,
): ArtifactDescriptor | undefined => {
  if ("source" in ref)
    return catalog.sources.find((source) => source.id === config.source.provider)?.output;
  if (visiting.has(ref.buildId)) return undefined;
  const build = config.builds.find((candidate) => candidate.id === ref.buildId);
  const target = catalog.producers
    .find((producer) => producer.id === build?.engine)
    ?.targets.find((candidate) => candidate.id === ref.targetId);
  if (!build || !target) return undefined;
  if (target.output) return target.output;
  if (!target.transform) return undefined;
  const inside = new Set([...visiting, build.id]);
  // A build with several inputs transforms what they have in common.
  const input = build.inputs?.length
    ? commonInputDescriptor(
        build.inputs.map((ref) => outputDescriptor(config, catalog, ref, inside)),
      )
    : build.input && outputDescriptor(config, catalog, build.input, inside);
  return input && applyArtifactDescriptorTransform(input, target.transform);
};

/**
 * Outputs of other builds that the multi-input build's engine accepts. Builds that would
 * create a cycle (they consume `buildId`, directly or not) are never offered.
 */
export const bundleCandidateOutputs = (
  config: ReleaseConfig,
  catalog: ReleaseCatalog,
  buildId: string,
): ReleaseOutputOption[] => {
  const consumer = config.builds.find((build) => build.id === buildId);
  const accepts = catalog.producers.find((producer) => producer.id === consumer?.engine)?.accepts;
  if (!accepts) return [];
  const options: ReleaseOutputOption[] = [];
  const chosen = new Set((consumer?.inputs ?? []).map((ref) => releaseOutputRefValue(ref)));
  for (const build of config.builds) {
    if (build.id === buildId || consumesBuild(config, build.id, buildId)) continue;
    const producer = catalog.producers.find((candidate) => candidate.id === build.engine);
    if (!producer) continue;
    for (const listed of build.targets) {
      const target = producer.targets.find((candidate) => candidate.id === listed.id);
      if (!target) continue;
      const ref = { buildId: build.id, targetId: target.id };
      // An input already chosen stays listed when this host cannot build it, so a workflow made for
      // another system can still be read and edited here.
      if (!buildTargetIsAvailable(target) && !chosen.has(releaseOutputRefValue(ref))) continue;
      const descriptor = outputDescriptor(config, catalog, ref, new Set());
      if (!descriptor || !matchesArtifact(descriptor, accepts)) continue;
      options.push({
        value: releaseOutputRefValue(ref),
        label: `${build.name?.trim() || producer.label} · ${targetDisplayLabel(target)}`,
        ref,
      });
    }
  }
  return options;
};

/**
 * Replaces the ordered explicit inputs of a build. Duplicates are dropped, keeping the first
 * occurrence. Returns false, leaving the build untouched, when a ref does not point at an existing
 * build target or would make the build consume itself.
 */
export const setBuildInputs = (
  config: ReleaseConfig,
  buildId: string,
  refs: ReleaseOutputRef[],
): boolean => {
  const build = config.builds.find((candidate) => candidate.id === buildId);
  if (!build) return false;
  const next: ReleaseOutputRef[] = [];
  const seen = new Set<string>();
  for (const ref of refs) {
    if (!("source" in ref)) {
      if (ref.buildId === buildId) return false;
      const producer = config.builds.find((candidate) => candidate.id === ref.buildId);
      if (!producer?.targets.some((target) => target.id === ref.targetId)) return false;
    }
    const key = releaseOutputRefValue(ref);
    if (seen.has(key)) continue;
    seen.add(key);
    next.push(structuredClone(toRaw(ref)));
  }
  build.inputs = next;
  return true;
};

/** The folder typed for a bundle input; empty when it keeps the folder named after the input. */
export const bundleInputPath = (build: ReleaseBuildProfileConfig, key: string): string => {
  const paths = build.config[BUNDLE_PATHS_KEY];
  const value =
    typeof paths === "object" && paths !== null ? (paths as Record<string, unknown>)[key] : "";
  return typeof value === "string" ? value : "";
};

/** Sets the folder a bundle places an input in; an empty value goes back to the default folder. */
export const setBundleInputPath = (
  build: ReleaseBuildProfileConfig,
  key: string,
  value: string,
): void => {
  const current = build.config[BUNDLE_PATHS_KEY];
  const paths: Record<string, unknown> =
    typeof current === "object" && current !== null ? { ...current } : {};
  if (value.trim()) paths[key] = value.trim();
  else delete paths[key];
  if (Object.keys(paths).length) build.config[BUNDLE_PATHS_KEY] = paths;
  else delete build.config[BUNDLE_PATHS_KEY];
};

const referenceMatchesOwner = (ref: ReleaseOutputRef | undefined, owner: ReleaseOutputOwnerRef) =>
  Boolean(
    ref &&
    ("source" in owner ? "source" in ref : "buildId" in ref && ref.buildId === owner.buildId),
  );

const buildConsumerLabel = (build: ReleaseBuildProfileConfig, catalog?: ReleaseCatalog) =>
  build.name?.trim() ||
  `${catalog?.buildTypes.find((type) => type.id === build.type)?.label || build.type} build`;

export const outputReferenceConsumers = (
  config: ReleaseConfig,
  owner: ReleaseOutputOwnerRef,
  catalog?: ReleaseCatalog,
): OutputReferenceConsumer[] => {
  const consumers: OutputReferenceConsumer[] = [];
  config.builds.forEach((build, index) => {
    const inputPosition = build.inputs?.findIndex((ref) => referenceMatchesOwner(ref, owner)) ?? -1;
    const path = referenceMatchesOwner(build.input, owner)
      ? `builds.${index}.input`
      : inputPosition >= 0
        ? `builds.${index}.inputs.${inputPosition}`
        : undefined;
    if (path)
      consumers.push({
        kind: "build",
        ownerId: build.id,
        label: buildConsumerLabel(build, catalog),
        path,
      });
  });
  config.destinations.forEach((destination, destinationIndex) => {
    const destinationLabel =
      catalog?.destinations.find((item) => item.id === destination.provider)?.label ||
      destination.provider;
    destination.slots.forEach((slot, slotIndex) => {
      if (!referenceMatchesOwner(slot.input, owner)) return;
      consumers.push({
        kind: "destination-slot",
        ownerId: slot.id,
        label: `${destinationLabel} · ${deploymentSlotLabel(slot, slotIndex)}`,
        path: `destinations.${destinationIndex}.slots.${slotIndex}.input`,
      });
    });
  });
  return consumers;
};

export const outputReferenceChangeImpact = (
  action: OutputReferenceChangeAction,
  consumers: OutputReferenceConsumer[],
) => {
  const consumerLabels = consumers.map((consumer) => consumer.label).join(", ");
  if (action.kind === "build-remove")
    return {
      confirmationRequired: true,
      message: consumerLabels
        ? `Removing “${action.buildName}” will leave these inputs pointing at a removed build: ${consumerLabels}. References will stay in place; update them manually.`
        : `Removing “${action.buildName}” will delete its build configuration.`,
    };
  if (!consumers.length) return { confirmationRequired: false };
  if (action.kind === "source-provider")
    return {
      confirmationRequired: true,
      message: `Changing the source provider from “${action.oldProvider}” to “${action.newProvider}” affects source outputs used by: ${consumerLabels}. Their references will stay set to Source; review compatibility after the change.`,
    };
  return { confirmationRequired: false };
};

export const issuesForPath = (issues: ValidationIssue[], path: string) =>
  issues.filter((issue) => issue.path === path || issue.path?.startsWith(`${path}.`));

export const deduplicateValidationIssues = (issues: ValidationIssue[]) => {
  const seen = new Set<string>();
  return issues.filter((issue) => {
    const key = JSON.stringify([issue.code, issue.path || "", issue.message, issue.severity]);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
};

export const releaseCanRun = (
  flow: ReleaseConfig | undefined,
  plan: ReleasePlan | undefined,
  issues: ValidationIssue[],
  running: boolean,
  planning: boolean,
  saveState: "saving" | "saved" | "error" = "saved",
  otherChecksPending = false,
  hasReadinessError = false,
  hasInvalidFormInput = false,
) =>
  Boolean(
    flow &&
    plan &&
    !running &&
    !planning &&
    !otherChecksPending &&
    !hasReadinessError &&
    !hasInvalidFormInput &&
    saveState !== "error" &&
    !issues.some((issue) => issue.severity === "error"),
  );

/**
 * What identifies a deployment on its destination, which the engine and platform icons do not say:
 * the folder it writes (its full path) or its first filled slot field ("Depot ID 1234").
 */
export const deploymentIdentity = (
  slot: ReleaseDestinationSlot,
  index: number,
  destination: { folder: boolean; slotFields?: ReleaseFieldDefinition[] },
) => {
  if (destination.folder) {
    const outputDir = String(slot.config.outputDir ?? "").trim();
    return outputDir
      ? deploymentFolderPath(outputDir, deploymentFolderName(slot, index))
      : undefined;
  }
  for (const field of destination.slotFields ?? []) {
    if (field.type !== "text" && field.type !== "number") continue;
    const value = slot.config[field.key];
    if ((typeof value === "string" || typeof value === "number") && String(value).trim())
      return `${field.label} ${String(value).trim()}`;
  }
  return undefined;
};

/**
 * Display label for a deployment: the name the person typed, else its identity on the destination
 * (or, failing that, the platform of its output), else a positional fallback. Nothing generated is stored on the slot, so the label follows the UI
 * language and the slot's current settings.
 */
export const deploymentSlotLabel = (
  slot: ReleaseDestinationSlot,
  index: number,
  translate?: ReleaseTranslate,
  identity?: string,
) =>
  slot.name?.trim() ||
  identity ||
  (translate
    ? translate("release-flow.deployment-default", { index: index + 1 })
    : `Deployment ${index + 1}`);

export const readinessLabel = (
  enabled: boolean,
  configured: boolean,
  hasIssues: boolean,
  translate?: ReleaseTranslate,
) => {
  if (!enabled) return translate ? translate("release-flow.disabled") : "Disabled";
  return configured && !hasIssues
    ? translate
      ? translate("release-flow.ready")
      : "Ready"
    : translate
      ? translate("release-flow.needs-attention")
      : "Needs attention";
};

export type ReleaseRepairRoute = "connections" | "builds" | "configuration" | "issues";

export const firstBlockingIssue = (issues: ValidationIssue[]) =>
  issues.find((issue) => issue.severity === "error");

export const clampBlockerIndex = (index: number, blockerCount: number) =>
  blockerCount === 0 ? 0 : Math.min(Math.max(index, 0), blockerCount - 1);

export const blockerAtIndex = (blockers: ValidationIssue[], index: number) =>
  blockers[clampBlockerIndex(index, blockers.length)];

export const releaseRepairRoute = (issue: ValidationIssue): ReleaseRepairRoute => {
  if (
    issue.path?.startsWith("builds.") ||
    /^destinations\.\d+\.slots\.\d+\.input(?:\.|$)/.test(issue.path || "")
  )
    return "builds";
  if (issue.path?.startsWith("source") || issue.path?.startsWith("destinations"))
    return "configuration";
  if (issue.code.startsWith("release.connection.")) return "connections";
  return "issues";
};

export interface ReleaseBlockerContext {
  targetLabel?: string;
  destinationLabel?: string;
  connectionLabel?: string;
  connectionFieldLabel?: string;
  hasMatchingConnection?: boolean;
}

export const releaseBlockerPresentation = (
  issue: ValidationIssue,
  context: ReleaseBlockerContext = {},
  translate?: ReleaseTranslate,
) => {
  const route = releaseRepairRoute(issue);
  const connectionLabel = context.connectionLabel;
  const configureLabel = context.destinationLabel || context.targetLabel;
  const connectionAction = connectionLabel
    ? context.hasMatchingConnection
      ? translate
        ? translate("release-flow.select-connection", { label: connectionLabel })
        : `Select ${connectionLabel} connection`
      : translate
        ? translate("release-flow.add-connection-action", { label: connectionLabel })
        : `Add ${connectionLabel} connection`
    : undefined;
  const title = connectionLabel
    ? translate
      ? translate("release-flow.connect-account", {
          label: connectionLabel,
          field: context.connectionFieldLabel || "account",
        })
      : `Connect your ${connectionLabel} ${context.connectionFieldLabel || "account"}`
    : route === "builds"
      ? translate
        ? translate("release-flow.configure-target", { label: context.targetLabel || "build" })
        : `Configure ${context.targetLabel || "build"}`
      : route === "configuration"
        ? translate
          ? translate("release-flow.configure-target", { label: configureLabel || "release" })
          : `Configure ${configureLabel || "release"}`
        : route === "connections"
          ? translate
            ? translate("release-flow.manage-connections")
            : "Manage connections"
          : translate
            ? translate("release-flow.review-issues")
            : "Resolve workflow issue";

  return {
    title,
    description: validationIssueText(issue, (key, params) => translate?.(key, params) ?? key),
    actionLabel:
      connectionAction ||
      (route === "builds"
        ? translate
          ? translate("release-flow.configure-build")
          : "Configure build"
        : route === "configuration"
          ? translate
            ? translate("release-flow.configure-target", { label: configureLabel || "release" })
            : `Configure ${configureLabel || "release"}`
          : route === "connections"
            ? translate
              ? translate("release-flow.manage-connections")
              : "Manage connections"
            : translate
              ? translate("release-flow.review-issues")
              : "Review issues"),
  };
};

export interface ReleaseReadinessInput {
  loading: boolean;
  inspectingSource: boolean;
  planning: boolean;
  hasPlan: boolean;
  hasReadinessError: boolean;
  blockingIssueCount: number;
  invalidFieldCount?: number;
}

export const releaseReadinessState = (readiness: ReleaseReadinessInput) =>
  readiness.hasReadinessError
    ? "error"
    : readiness.blockingIssueCount || readiness.invalidFieldCount
      ? "attention"
      : readiness.loading || readiness.inspectingSource || readiness.planning || !readiness.hasPlan
        ? "checking"
        : "ready";

export const dashboardShipIntentAction = (options: DashboardShipIntentActionOptions) => {
  if (!options.intent || !options.workflowMatchesRoute || options.loading) return "wait" as const;
  if (options.readiness === "checking") return "wait" as const;
  return options.readiness === "ready" && options.canShip
    ? ("ship" as const)
    : ("blocked" as const);
};

export const applyProducerInspection = (
  build: ReleaseBuildProfileConfig,
  buildIndex: number,
  inspection: ProducerInspection,
  options: ApplyProducerInspectionOptions = {},
) => {
  for (const [key, value] of Object.entries(
    options.applyFieldValues === false ? {} : inspection.fieldValues || {},
  )) {
    const targetMatch = key.match(/^targets\.([^.]+)\.config\.(.+)$/);
    if (targetMatch) {
      const target = build.targets.find((candidate) => candidate.id === targetMatch[1]);
      if (target) target.config[targetMatch[2]] = value;
      continue;
    }
    build.config[key.replace(/^config\./, "")] = value;
  }
  const issues = (inspection.issues || []).map((issue) => {
    const targetMatch = issue.path?.match(/^targets\.([^.]+)(?:\.(.*))?$/);
    if (!targetMatch)
      return {
        ...issue,
        path: issue.path ? `builds.${buildIndex}.${issue.path}` : `builds.${buildIndex}`,
      };
    const targetIndex = build.targets.findIndex((target) => target.id === targetMatch[1]);
    return {
      ...issue,
      path:
        targetIndex >= 0
          ? `builds.${buildIndex}.targets.${targetIndex}${targetMatch[2] ? `.${targetMatch[2]}` : ""}`
          : `builds.${buildIndex}`,
    };
  });
  return { options: inspection.fieldOptions || {}, issues };
};

export const plannerAcceptsBuildCandidate = (
  plan: ReleasePlan,
  candidateId: string,
  buildIndex: number,
  destinationIndex: number,
  slotIndex: number,
) => {
  const buildPath = `builds.${buildIndex}`;
  const slotPath = `destinations.${destinationIndex}.slots.${slotIndex}.input`;
  return (
    plan.producers.some((producer) => producer.id === candidateId) &&
    !plan.issues.some(
      (issue) =>
        issue.severity === "error" &&
        (issue.path === buildPath ||
          issue.path?.startsWith(`${buildPath}.`) ||
          issue.path === slotPath ||
          issue.path?.startsWith(`${slotPath}.`)),
    )
  );
};

export const probeCompatibleBuildCandidates = async (
  config: ReleaseConfig,
  catalog: ReleaseCatalog,
  destinationId: string,
  slotId: string,
  planCandidate: (config: ReleaseConfig) => Promise<ReleasePlan | undefined>,
  shouldContinue: () => boolean = () => true,
): Promise<CompatibleBuildCandidate[]> => {
  const destinationIndex = config.destinations.findIndex(
    (destination) => destination.id === destinationId,
  );
  if (destinationIndex < 0) return [];
  const slotIndex = config.destinations[destinationIndex].slots.findIndex(
    (slot) => slot.id === slotId,
  );
  if (slotIndex < 0) return [];

  const candidates: CompatibleBuildCandidate[] = [];
  let candidateNumber = 0;
  for (const buildType of catalog.buildTypes) {
    for (const engine of buildEnginesFor(catalog, buildType.id)) {
      // Multi-input builds need explicit inputs, which a deployment slot cannot choose.
      if (isManyInputEngine(catalog, engine.id)) continue;
      for (const target of buildTargetsFor(catalog, engine.id, buildType.id)) {
        if (!shouldContinue()) return candidates;
        if (!buildTargetIsAvailable(target)) continue;

        let candidateId = `__compatible-build-${candidateNumber++}`;
        while (config.builds.some((build) => build.id === candidateId))
          candidateId = `__compatible-build-${candidateNumber++}`;
        const candidate = createBuildProfile(catalog, buildType.id, engine.id, candidateId, [
          target.id,
        ]);
        if (!candidate) continue;

        const candidateConfig = structuredClone(toRaw(config));
        candidateConfig.builds.push(candidate);
        candidateConfig.destinations[destinationIndex].slots[slotIndex].input = {
          buildId: candidate.id,
          targetId: target.id,
        };
        const plan = await planCandidate(candidateConfig);
        if (!shouldContinue()) return candidates;
        if (
          plan &&
          plannerAcceptsBuildCandidate(
            plan,
            candidate.id,
            candidateConfig.builds.length - 1,
            destinationIndex,
            slotIndex,
          )
        )
          candidates.push({
            type: buildType.id,
            engine: engine.id,
            target: target.id,
            typeLabel: buildType.label,
            engineLabel: engine.label,
            targetLabel: targetDisplayLabel(target),
          });
      }
    }
  }
  return candidates;
};

export const connectionMatchesIntegration = (connection: Connection, integration?: string) =>
  !integration ||
  connection.pluginName === integration ||
  connection.integrationName === integration;

const outputKey = (ref: ReleaseOutputRef) =>
  "source" in ref ? "source" : `${ref.buildId}:${ref.targetId}`;

const outputTarget = (config: ReleaseConfig, catalog: ReleaseCatalog, ref: ReleaseOutputRef) => {
  if ("source" in ref) return undefined;
  const build = config.builds.find((candidate) => candidate.id === ref.buildId);
  const producer = catalog.producers.find((candidate) => candidate.id === build?.engine);
  return { build, producer, target: producer?.targets.find((item) => item.id === ref.targetId) };
};

const outputLabel = (config: ReleaseConfig, catalog: ReleaseCatalog, ref: ReleaseOutputRef) => {
  if ("source" in ref) {
    return `Source — ${catalog.sources.find((source) => source.id === config.source.provider)?.label ?? config.source.provider}`;
  }
  const { build, producer, target } = outputTarget(config, catalog, ref)!;
  return `${build?.name || producer?.label || build?.engine || ref.buildId} — ${target ? targetDisplayLabel(target) : ref.targetId}`;
};

const outputTargetLabel = (
  config: ReleaseConfig,
  catalog: ReleaseCatalog,
  ref: ReleaseOutputRef,
) => {
  const target = outputTarget(config, catalog, ref)?.target;
  return target ? targetDisplayLabel(target) : undefined;
};

const outputIcon = (config: ReleaseConfig, catalog: ReleaseCatalog, ref: ReleaseOutputRef) => {
  const target = outputTarget(config, catalog, ref)?.target;
  if (!target) return undefined;
  // A bundle's target names no platform; it ships the one its inputs share.
  const shared = target.output ? undefined : outputDescriptor(config, catalog, ref, new Set());
  return targetIconClass(
    shared?.platform ? { ...target, output: { platform: shared.platform } } : target,
  );
};

const outputRefFromArtifact = (ref: ArtifactRef): ReleaseOutputRef =>
  "source" in ref ? { source: true } : { buildId: ref.producerId, targetId: ref.outputId };

/** Lists the inputs a build resolves to, in order: configured refs first, then the planner's. */
export const plannedBuildInputLabel = (
  config: ReleaseConfig,
  plan: ReleasePlan | undefined,
  catalog: ReleaseCatalog,
  buildId: string,
) => {
  const build = config.builds.find((candidate) => candidate.id === buildId);
  const planned = plan?.producers.find((producer) => producer.id === buildId);
  const refs: ReleaseOutputRef[] = build?.inputs?.length
    ? build.inputs
    : build?.input
      ? [build.input]
      : planned?.inputs?.length
        ? planned.inputs.map(outputRefFromArtifact)
        : planned?.input
          ? [outputRefFromArtifact(planned.input)]
          : [];
  if (!refs.length) return undefined;
  return refs
    .map((ref) =>
      "buildId" in ref && ref.buildId.startsWith("__auto__")
        ? "Automatic conversion output"
        : outputLabel(config, catalog, ref),
    )
    .join(", ");
};

/**
 * What keeps an output from being built on this host: the availability of its target, or, for a
 * bundle of several outputs, of the first input that cannot be built here.
 */
export const unavailableOutput = (
  config: ReleaseConfig,
  catalog: ReleaseCatalog | undefined,
  buildId: string,
  targetId: string,
  seen = new Set<string>(),
): Availability | undefined => {
  const build = config.builds.find((item) => item.id === buildId);
  const producer = catalog?.producers.find((item) => item.id === build?.engine);
  if (producer?.inputs === "many") {
    if (seen.has(buildId)) return undefined;
    seen.add(buildId);
    for (const ref of build?.inputs ?? []) {
      if (!("buildId" in ref)) continue;
      const found = unavailableOutput(config, catalog, ref.buildId, ref.targetId, seen);
      if (found) return found;
    }
    return undefined;
  }
  const availability = producer?.targets.find((item) => item.id === targetId)?.availability;
  return availability?.available === false ? availability : undefined;
};

export const planOutputOptions = (
  config: ReleaseConfig,
  plan: ReleasePlan,
  catalog: ReleaseCatalog,
): ReleaseOutputOption[] => {
  const options = plan.outputs.map((output) => ({
    value: outputKey(output.ref),
    label: outputLabel(config, catalog, output.ref),
    icon: outputIcon(config, catalog, output.ref),
    targetLabel: outputTargetLabel(config, catalog, output.ref),
    ref: output.ref,
  }));
  // Outputs this host cannot build are left out of the plan but stay selectable, so a
  // deployment that takes one can still be edited and shows what it reads.
  for (const build of config.builds) {
    for (const target of build.targets) {
      const ref = { buildId: build.id, targetId: target.id };
      if (
        options.some((option) => option.value === outputKey(ref)) ||
        !unavailableOutput(config, catalog, build.id, target.id)
      )
        continue;
      options.push({
        value: outputKey(ref),
        label: outputLabel(config, catalog, ref),
        icon: outputIcon(config, catalog, ref),
        targetLabel: outputTargetLabel(config, catalog, ref),
        ref,
      });
    }
  }
  return options;
};

export const planBuildInputOptions = (
  config: ReleaseConfig,
  plan: ReleasePlan | undefined,
  catalog: ReleaseCatalog,
  buildId: string,
): ReleaseOutputOption[] => {
  const choices = plan?.buildInputChoices;
  if (!choices || !Object.hasOwn(choices, buildId)) return [];
  return choices[buildId].map((ref) => ({
    value: outputKey(ref),
    label: outputLabel(config, catalog, ref),
    icon: outputIcon(config, catalog, ref),
    targetLabel: outputTargetLabel(config, catalog, ref),
    ref,
  }));
};
