import {
  planRelease,
  withoutHostUnavailableBuilds,
  type ReleaseConfig,
  type ReleasePlanningContext,
  type ReleaseRegistry,
  type ValidationIssue,
} from "@pipelab/shared";
import { withoutUnavailableDestinations } from "./unavailable-destinations";
import type { PlanReleaseForHostResult } from "./plan-for-host.types";

/**
 * The one way a saved workflow is planned for this installation: Cloud and host-unavailable parts are
 * dropped first, exactly as a run does. Every consumer of "what does this workflow use" starts here.
 */
export const releaseConfigForHost = (
  config: ReleaseConfig,
  registry: ReleaseRegistry,
  host: ReleasePlanningContext["host"],
): ReleaseConfig =>
  withoutHostUnavailableBuilds(withoutUnavailableDestinations(config), registry, host);

/**
 * A workflow with no destination left on this host would build nothing and still report a
 * successful run, so it is not ready to ship. Build-only plans stay valid in the generic planner.
 */
export const noDestinationIssue: ValidationIssue = {
  code: "release.destination.none",
  message: "Add an enabled destination before shipping this workflow.",
  severity: "error",
  path: "destinations",
};

export const planReleaseForHost = (
  config: ReleaseConfig,
  registry: ReleaseRegistry,
  context: ReleasePlanningContext,
): PlanReleaseForHostResult => {
  const resolved = releaseConfigForHost(config, registry, context.host);
  const plan = planRelease(resolved, registry, context);
  if (!resolved.destinations.some((destination) => destination.enabled))
    plan.issues.push(noDestinationIssue);
  return { config: resolved, plan };
};
