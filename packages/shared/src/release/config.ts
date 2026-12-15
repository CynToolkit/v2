import {
  RELEASE_CONFIG_VERSION,
  RELEASE_BEFORE_DEPLOY_MODES,
  type ReleaseConfig,
  type ReleaseDestinationSlot,
  type ReleaseBeforeDeployMode,
  type ReleaseRegistry,
  type ValidationIssue,
} from "./types";
import type { ConnectionsConfig } from "../config.schema";
import { isSafePersistedId } from "../persisted-id";
import { validateReleaseTriggers } from "./trigger";
import type { ValidationCode } from "./validation-codes";

import { isRecord } from "../guards";
const requiredString = (value: unknown): value is string =>
  typeof value === "string" && value.trim().length > 0;

export const releaseBeforeDeployMode = (
  slot: Pick<ReleaseDestinationSlot, "beforeDeployMode" | "beforeDeploy">,
): ReleaseBeforeDeployMode =>
  slot.beforeDeployMode ?? (slot.beforeDeploy === undefined ? "inherit" : "custom");

export const shouldInspectReleaseProviderConfig = (config: unknown) => {
  const containsEnvironmentReference = (value: unknown): boolean => {
    if (Array.isArray(value)) return value.some(containsEnvironmentReference);
    if (typeof value === "object" && value !== null)
      return Object.values(value).some(containsEnvironmentReference);
    if (typeof value !== "string") return false;
    return [...value.matchAll(/\$\{\{([^{}]+)\}\}/g)].some((match) =>
      match[1].trim().startsWith("env."),
    );
  };

  return !containsEnvironmentReference(config);
};

export const validateReleaseConfigShape = (config: unknown): ValidationIssue[] => {
  const issues: ValidationIssue[] = [];
  if (!isRecord(config)) {
    return [
      {
        code: "release.config.invalid",
        message: "Release configuration must be an object.",
        severity: "error",
      },
    ];
  }
  const value = config;
  if (value.version !== RELEASE_CONFIG_VERSION)
    issues.push({
      code: "release.config.version",
      message: `Only release configuration version ${RELEASE_CONFIG_VERSION} is supported.`,
      params: { version: RELEASE_CONFIG_VERSION },
      severity: "error",
      path: "version",
    });
  for (const key of ["id", "project", "name"] as const) {
    if (!requiredString(value[key]))
      issues.push({
        code: "release.config.required",
        message: `${key} is required.`,
        params: { field: key },
        severity: "error",
        path: key,
      });
  }
  if (value.description !== undefined && typeof value.description !== "string")
    issues.push({
      code: "release.config.description",
      message: "description must be a string when present.",
      severity: "error",
      path: "description",
    });
  if (!isSafePersistedId(value.id))
    issues.push({
      code: "release.config.id.invalid",
      message: "id must be a safe non-empty persisted ID.",
      severity: "error",
      path: "id",
    });
  if (!isSafePersistedId(value.project))
    issues.push({
      code: "release.config.project.invalid",
      message: "project must be a safe non-empty persisted ID.",
      severity: "error",
      path: "project",
    });
  if (
    !isRecord(value.source) ||
    !requiredString(value.source.provider) ||
    !isRecord(value.source.config)
  ) {
    issues.push({
      code: "release.source.invalid",
      message: "A source provider and config are required.",
      severity: "error",
      path: "source",
    });
  }
  if (!Array.isArray(value.builds))
    issues.push({
      code: "release.builds.invalid",
      message: "Build profiles must be an array.",
      severity: "error",
      path: "builds",
    });
  if (!Array.isArray(value.destinations))
    issues.push({
      code: "release.destinations.invalid",
      message: "Destinations must be an array.",
      severity: "error",
      path: "destinations",
    });
  if (value.notifications !== undefined && !Array.isArray(value.notifications))
    issues.push({
      code: "release.notifications.invalid",
      message: "Notifications must be an array.",
      severity: "error",
      path: "notifications",
    });
  const ids = new Map<string, string>();
  const addId = (scope: string, id: unknown, path: string) => {
    if (!requiredString(id)) return;
    const key = `${scope}:${id}`;
    const previous = ids.get(key);
    if (previous) {
      issues.push({
        code: "release.config.duplicate-id",
        message: `ID '${id}' is already used at ${previous}.`,
        params: { id, path: previous },
        severity: "error",
        path,
      });
    } else ids.set(key, path);
  };

  const validateHooks = (hooks: unknown, path: string, legacy = false): void => {
    if (hooks === undefined) return;
    if (!Array.isArray(hooks)) {
      issues.push({
        code: legacy ? "release.build.before-build.array" : "release.hooks.array",
        message: "Hooks must be an array of configured commands.",
        severity: "error",
        path,
      });
      return;
    }
    for (const [index, hook] of hooks.entries()) {
      if (
        !isRecord(hook) ||
        !isSafePersistedId(hook.id) ||
        typeof hook.enabled !== "boolean" ||
        typeof hook.command !== "string" ||
        (hook.enabled && !requiredString(hook.command))
      ) {
        issues.push({
          code: legacy ? "release.build.before-build.hook" : "release.hooks.command",
          message: "Hooks require a safe ID and enabled state. An enabled hook requires a command.",
          severity: "error",
          path: `${path}.${index}`,
        });
        continue;
      }
      addId(path, hook.id, `${path}.${index}.id`);
    }
  };

  for (const [index, build] of (Array.isArray(value.builds) ? value.builds : []).entries()) {
    const path = `builds.${index}`;
    if (
      !isRecord(build) ||
      !requiredString(build.id) ||
      !requiredString(build.type) ||
      !requiredString(build.engine) ||
      !isRecord(build.config) ||
      !Array.isArray(build.targets)
    ) {
      issues.push({
        code: "release.build.invalid",
        message: "Build profiles require id, type, engine, config, and targets.",
        severity: "error",
        path,
      });
      continue;
    }
    addId("build", build.id, `${path}.id`);
    if (build.name !== undefined && !requiredString(build.name))
      issues.push({
        code: "release.build.name",
        message: "Build name must be a non-empty string when present.",
        severity: "error",
        path: `${path}.name`,
      });
    for (const [targetIndex, target] of build.targets.entries()) {
      if (!isRecord(target) || !requiredString(target.id) || !isRecord(target.config))
        issues.push({
          code: "release.build.target.invalid",
          message: "Build targets require id and config.",
          severity: "error",
          path: `${path}.targets.${targetIndex}`,
        });
      else addId(`${path}.targets`, target.id, `${path}.targets.${targetIndex}.id`);
      if (isRecord(target) && target.input !== undefined) {
        issues.push({
          code: "release.build.target.input.unsupported",
          message: "Build target input is not supported; configure input on the build profile.",
          severity: "error",
          path: `${path}.targets.${targetIndex}.input`,
        });
      }
    }
    if (build.input !== undefined && !isReleaseOutputRef(build.input))
      issues.push({
        code: "release.build.input.invalid",
        message: "Build input must be a source or build/target reference.",
        severity: "error",
        path: `${path}.input`,
      });
    if (
      build.inputs !== undefined &&
      (!Array.isArray(build.inputs) || !build.inputs.every((input) => isReleaseOutputRef(input)))
    )
      issues.push({
        code: "release.build.inputs.invalid",
        message: "Build inputs must be a list of source or build/target references.",
        severity: "error",
        path: `${path}.inputs`,
      });
    validateHooks(build.beforeBuild, `${path}.beforeBuild`, true);
    validateHooks(build.afterBuild, `${path}.afterBuild`);
  }
  for (const [index, destination] of (Array.isArray(value.destinations)
    ? value.destinations
    : []
  ).entries()) {
    const path = `destinations.${index}`;
    if (
      !isRecord(destination) ||
      !requiredString(destination.id) ||
      !requiredString(destination.provider) ||
      typeof destination.enabled !== "boolean" ||
      !isRecord(destination.config) ||
      !Array.isArray(destination.slots)
    ) {
      issues.push({
        code: "release.destination.invalid",
        message: "Destinations require id, provider, enabled, config, and slots.",
        severity: "error",
        path,
      });
      continue;
    }
    addId("destination", destination.id, `${path}.id`);
    validateHooks(destination.beforeDeploy, `${path}.beforeDeploy`);
    validateHooks(destination.afterDeploy, `${path}.afterDeploy`);
    for (const [slotIndex, slot] of destination.slots.entries()) {
      const slotPath = `${path}.slots.${slotIndex}`;
      const input = isRecord(slot) ? slot.input : undefined;
      const validInput = input === undefined || isReleaseOutputRef(input);
      if (
        !isRecord(slot) ||
        !requiredString(slot.id) ||
        typeof slot.enabled !== "boolean" ||
        !validInput ||
        !isRecord(slot.config)
      )
        issues.push({
          code: "release.destination.slot.invalid",
          message: "Destination slots require id, enabled, input, and config.",
          severity: "error",
          path: slotPath,
        });
      else {
        addId(`${path}.slots`, slot.id, `${slotPath}.id`);
        validateHooks(slot.beforeDeploy, `${slotPath}.beforeDeploy`);
        if (
          slot.beforeDeployMode !== undefined &&
          !RELEASE_BEFORE_DEPLOY_MODES.some((mode) => mode === slot.beforeDeployMode)
        )
          issues.push({
            code: "release.hooks.before-deploy-mode",
            message: "Before-deployment hook mode must be inherit, custom, or skip.",
            severity: "error",
            path: `${slotPath}.beforeDeployMode`,
          });
        if (slot.name !== undefined && !requiredString(slot.name))
          issues.push({
            code: "release.destination.slot.name",
            message: "Destination slot name must be a non-empty string when present.",
            severity: "error",
            path: `${slotPath}.name`,
          });
      }
    }
  }
  for (const [index, notification] of (Array.isArray(value.notifications)
    ? value.notifications
    : []
  ).entries()) {
    const path = `notifications.${index}`;
    if (
      !isRecord(notification) ||
      !requiredString(notification.id) ||
      !requiredString(notification.provider) ||
      typeof notification.enabled !== "boolean" ||
      !isRecord(notification.config) ||
      (notification.name !== undefined && !requiredString(notification.name))
    ) {
      issues.push({
        code: "release.notification.invalid",
        message: "Notifications require id, provider, enabled, and config.",
        severity: "error",
        path,
      });
      continue;
    }
    addId("notification", notification.id, `${path}.id`);
    if (notification.triggers !== undefined) {
      const triggerKinds = new Set([
        "success",
        "failure",
        "destination-completed",
        "destination-failed",
      ]);
      const valid =
        Array.isArray(notification.triggers) &&
        notification.triggers.every(
          (trigger) =>
            isRecord(trigger) &&
            typeof trigger.on === "string" &&
            triggerKinds.has(trigger.on) &&
            (trigger.on === "success" ||
              trigger.on === "failure" ||
              requiredString(trigger.destinationId)),
        );
      if (!valid)
        issues.push({
          code: "release.notification.triggers",
          message: "Notification triggers must be success, failure, or a destination outcome.",
          severity: "error",
          path: `${path}.triggers`,
        });
    }
  }
  if (value.continueOnError !== undefined && typeof value.continueOnError !== "boolean")
    issues.push({
      code: "release.config.continue-on-error",
      message: "continueOnError must be a boolean.",
      severity: "error",
      path: "continueOnError",
    });
  issues.push(...validateReleaseTriggers(value.triggers));
  issues.push(...validateWorkflowSettings(value.settings));
  return issues;
};

const positiveInteger = (value: unknown) =>
  typeof value === "number" && Number.isInteger(value) && value >= 1;

const validateWorkflowSettings = (settings: unknown): ValidationIssue[] => {
  if (settings === undefined) return [];
  const issue = (
    code: ValidationCode,
    path: string,
    message: string,
    params?: Record<string, string | number>,
  ): ValidationIssue => ({
    code,
    message,
    severity: "error",
    path: `settings${path}`,
    ...(params ? { params } : {}),
  });
  if (!isRecord(settings))
    return [issue("release.config.settings", "", "settings must be an object.")];
  const issues: ValidationIssue[] = [];
  for (const key of [
    "checkDestinations",
    "keepFailedArtifacts",
    "prefillVersionFromSource",
    "holdUploadsForHooks",
  ])
    if (settings[key] !== undefined && typeof settings[key] !== "boolean")
      issues.push(
        issue("release.config.settings.boolean", `.${key}`, `${key} must be a boolean.`, {
          field: key,
        }),
      );
  const retention = settings.retention;
  if (retention !== undefined) {
    if (!isRecord(retention))
      issues.push(
        issue(
          "release.config.settings.retention-object",
          ".retention",
          "retention must be an object.",
        ),
      );
    else {
      for (const group of ["history", "artifacts"]) {
        const rules = retention[group];
        if (rules === undefined) continue;
        if (!isRecord(rules)) {
          issues.push(
            issue(
              "release.config.settings.retention-group-object",
              `.retention.${group}`,
              `${group} must be an object.`,
              { group },
            ),
          );
          continue;
        }
        for (const key of ["maxRuns", "maxAgeDays"])
          if (rules[key] !== undefined && !positiveInteger(rules[key]))
            issues.push(
              issue(
                "release.config.settings.positive-integer",
                `.retention.${group}.${key}`,
                `${key} must be a whole number of at least 1.`,
                { field: key },
              ),
            );
      }
      if (retention.failedMaxAgeDays !== undefined && !positiveInteger(retention.failedMaxAgeDays))
        issues.push(
          issue(
            "release.config.settings.positive-integer",
            ".retention.failedMaxAgeDays",
            "failedMaxAgeDays must be a whole number of at least 1.",
            { field: "failedMaxAgeDays" },
          ),
        );
      if (
        retention.keepLatestSuccessful !== undefined &&
        typeof retention.keepLatestSuccessful !== "boolean"
      )
        issues.push(
          issue(
            "release.config.settings.keep-latest-successful-boolean",
            ".retention.keepLatestSuccessful",
            "keepLatestSuccessful must be a boolean.",
          ),
        );
    }
  }
  const notifications = settings.notifications;
  if (notifications !== undefined) {
    if (!isRecord(notifications))
      issues.push(
        issue(
          "release.config.settings.notifications-object",
          ".notifications",
          "notifications must be an object.",
        ),
      );
    else
      for (const key of ["onSuccess", "onFailure"])
        if (notifications[key] !== undefined && typeof notifications[key] !== "boolean")
          issues.push(
            issue(
              "release.config.settings.boolean",
              `.notifications.${key}`,
              `${key} must be a boolean.`,
              {
                field: key,
              },
            ),
          );
  }
  return issues;
};

export const isReleaseOutputRef = (
  value: unknown,
): value is ReleaseConfig["builds"][number]["input"] =>
  isRecord(value) &&
  ((value.source === true && Object.keys(value).length === 1) ||
    (requiredString(value.buildId) &&
      requiredString(value.targetId) &&
      Object.keys(value).every((key) => key === "buildId" || key === "targetId")));

export class ReleaseConfigParseError extends Error {
  readonly issues: ValidationIssue[];

  constructor(issues: ValidationIssue[]) {
    super(
      issues.map((issue) => `${issue.path ? `${issue.path}: ` : ""}${issue.message}`).join(" "),
    );
    this.name = "ReleaseConfigParseError";
    this.issues = issues;
  }
}

const assertReleaseConfigShape: (value: unknown) => asserts value is ReleaseConfig = (value) => {
  const issues = validateReleaseConfigShape(value);
  if (issues.length > 0) throw new ReleaseConfigParseError(issues);
};

export const parseReleaseConfig = (input: unknown): ReleaseConfig => {
  assertReleaseConfigShape(input);
  return input;
};

export const createReleaseConfig = (
  input: Pick<ReleaseConfig, "id" | "project" | "name" | "source"> &
    Partial<Pick<ReleaseConfig, "description" | "continueOnError">>,
): ReleaseConfig => ({
  version: RELEASE_CONFIG_VERSION,
  id: input.id,
  project: input.project,
  name: input.name,
  ...(input.description === undefined ? {} : { description: input.description }),
  ...(input.continueOnError === undefined ? {} : { continueOnError: input.continueOnError }),
  source: input.source,
  builds: [],
  destinations: [],
});

export const validateReleaseConnectionReferences = (
  config: ReleaseConfig,
  registry: ReleaseRegistry,
  connections: ConnectionsConfig,
): ValidationIssue[] => {
  const issues: ValidationIssue[] = [];
  const knownById = new Map(
    connections.connections.map((connection) => [connection.id, connection]),
  );
  const knownByAlias = new Map(
    (connections.workflowBindings || []).flatMap((binding) => {
      if (binding.workflowId !== config.id) return [];
      const connection = knownById.get(binding.connectionId);
      return connection ? [[binding.alias, connection] as const] : [];
    }),
  );
  const check = (
    fields: ReleaseRegistry["sources"][number]["fields"] | undefined,
    values: Record<string, unknown>,
    path: string,
  ) => {
    for (const field of fields || []) {
      if (field.type !== "connection") continue;
      const selected = values[field.key];
      if (selected === undefined || selected === null || selected === "") continue;
      const connection = typeof selected === "string" ? knownByAlias.get(selected) : undefined;
      if (typeof selected !== "string" || !connection) {
        if (typeof selected === "string" && /^[A-Za-z_][A-Za-z0-9_-]*$/.test(selected)) continue;
        issues.push({
          code: "release.connection.missing",
          message: `Connection '${String(selected)}' does not exist.`,
          params: { connection: String(selected) },
          severity: "error",
          path: `${path}.${field.key}`,
        });
        continue;
      }
      if (
        field.integration &&
        connection.pluginName !== field.integration &&
        connection.integrationName !== field.integration
      )
        issues.push({
          code: "release.connection.integration",
          message: `Connection '${selected}' does not belong to integration '${field.integration}'.`,
          params: { connection: selected, integration: field.integration },
          severity: "error",
          path: `${path}.${field.key}`,
        });
    }
  };
  check(
    registry.sources.find((source) => source.id === config.source.provider)?.fields,
    config.source.config,
    "source.config",
  );
  for (const build of config.builds) {
    const producer = registry.producers.find((candidate) => candidate.id === build.engine);
    check(producer?.fields, build.config, `builds.${config.builds.indexOf(build)}.config`);
    for (const target of build.targets)
      check(
        producer?.targets.find((candidate) => candidate.id === target.id)?.fields,
        target.config,
        `builds.${config.builds.indexOf(build)}.targets.${build.targets.indexOf(target)}.config`,
      );
  }
  for (const destination of config.destinations) {
    const definition = registry.destinations.find(
      (candidate) => candidate.id === destination.provider,
    );
    check(
      definition?.fields,
      destination.config,
      `destinations.${config.destinations.indexOf(destination)}.config`,
    );
    for (const slot of destination.slots)
      check(
        definition?.slotFields,
        slot.config,
        `destinations.${config.destinations.indexOf(destination)}.slots.${destination.slots.indexOf(slot)}.config`,
      );
  }
  for (const [index, notification] of (config.notifications ?? []).entries())
    check(
      registry.notifications?.find((candidate) => candidate.id === notification.provider)?.fields,
      notification.config,
      `notifications.${index}.config`,
    );
  return issues;
};
