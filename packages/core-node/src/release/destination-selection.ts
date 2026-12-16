import type {
  ReleaseConfig,
  ReleaseDestinationConfig,
  ReleasePlanningContext,
  ReleaseRegistry,
  ValidationIssue,
} from "@pipelab/shared";
import { releaseConfigForHost } from "./plan-for-host";
import type { DestinationSelector, ScopedReleaseConfig } from "./destination-selection.types";

const parseSelector = (selector: DestinationSelector) => {
  const separator = selector.indexOf(":");
  return separator < 0
    ? { destinationId: selector, slotId: undefined }
    : { destinationId: selector.slice(0, separator), slotId: selector.slice(separator + 1) };
};

const selectionIssue = (
  code: Extract<ValidationIssue["code"], `release.destination.selection.${string}`>,
  message: string,
  params: ValidationIssue["params"],
): ValidationIssue => ({ code, message, params, severity: "error", path: "destinations" });

const describe = (destination: ReleaseDestinationConfig) => destination.name || destination.id;

/**
 * Narrows a workflow to the destinations chosen for one run, so a test run can ship to a single
 * place without editing the saved workflow. The planner only builds what an enabled destination
 * consumes, so turning the rest off is enough for builds nobody needs to be left out of the plan.
 *
 * A selector names a destination by id, or one of its slots as `id:slot`. Naming something that does
 * not exist, that the workflow turned off, or that this host cannot reach is an error: shipping
 * to nothing, or to something else, would report a successful run.
 */
export const scopeReleaseConfigToDestinations = (
  config: ReleaseConfig,
  selectors: readonly DestinationSelector[],
  registry: ReleaseRegistry,
  host: ReleasePlanningContext["host"],
): ScopedReleaseConfig => {
  const issues: ValidationIssue[] = [];
  const available = config.destinations.map((destination) => destination.id).join(", ");
  const wholeDestinations = new Set<string>();
  const slotsByDestination = new Map<string, Set<string>>();

  for (const selector of new Set(selectors)) {
    const { destinationId, slotId } = parseSelector(selector);
    const destination = config.destinations.find((candidate) => candidate.id === destinationId);
    if (!destination) {
      issues.push(
        selectionIssue(
          "release.destination.selection.unknown",
          `No destination named ${selector} in this workflow. Available: ${available || "none"}.`,
          { destination: selector, available: available || "none" },
        ),
      );
      continue;
    }
    if (!destination.enabled) {
      issues.push(
        selectionIssue(
          "release.destination.selection.disabled",
          `Destination ${describe(destination)} is turned off in this workflow.`,
          { destination: describe(destination) },
        ),
      );
      continue;
    }
    if (slotId === undefined) {
      wholeDestinations.add(destinationId);
      continue;
    }
    const slot = destination.slots.find((candidate) => candidate.id === slotId);
    if (!slot) {
      issues.push(
        selectionIssue(
          "release.destination.selection.unknown",
          `No destination named ${selector} in this workflow. Available: ${available || "none"}.`,
          { destination: selector, available: available || "none" },
        ),
      );
      continue;
    }
    if (!slot.enabled) {
      issues.push(
        selectionIssue(
          "release.destination.selection.disabled",
          `Destination ${selector} is turned off in this workflow.`,
          { destination: selector },
        ),
      );
      continue;
    }
    slotsByDestination.set(
      destinationId,
      (slotsByDestination.get(destinationId) ?? new Set()).add(slotId),
    );
  }
  if (issues.length) return { config, issues };

  const scoped: ReleaseConfig = {
    ...config,
    destinations: config.destinations.map((destination) => {
      const slotIds = slotsByDestination.get(destination.id);
      if (wholeDestinations.has(destination.id)) return destination;
      if (!slotIds) return { ...destination, enabled: false };
      return {
        ...destination,
        slots: destination.slots.map((slot) => ({
          ...slot,
          enabled: slot.enabled && slotIds.has(slot.id),
        })),
      };
    }),
  };

  // A destination this installation cannot reach (Cloud without a Worker) is dropped by the host
  // resolution; without this check the run would fail with a generic "no destination" message.
  const reachable = releaseConfigForHost(scoped, registry, host);
  for (const destination of scoped.destinations) {
    if (!destination.enabled) continue;
    if (reachable.destinations.find((candidate) => candidate.id === destination.id)?.enabled)
      continue;
    issues.push(
      selectionIssue(
        "release.destination.selection.unavailable",
        `Destination ${describe(destination)} is not available on this installation.`,
        { destination: describe(destination) },
      ),
    );
  }
  return { config: scoped, issues };
};
