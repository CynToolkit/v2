import type {
  ConnectionTestDefinition,
  ConnectionTestProgress,
  PreflightCheck,
  PreflightResult,
  ProviderDefinition,
  ReleaseConfig,
  ReleaseRegistry,
} from "@pipelab/shared";
import type {
  Workflow,
  WorkflowConnectionRequirement,
  WorkflowValueResolver,
} from "@pipelab/workflow-runtime";
import { PREFLIGHT_STEP_ID, PREFLIGHT_TASK_ID } from "@pipelab/shared";
import { findConnectionTest, runConnectionTest } from "../handlers/connection-test";
import type { ProviderServices } from "../workflow-tasks";
import type { RunPreflightsInput } from "./preflight.types";

export interface PreflightOutcome {
  stepId: string;
  destinationId: string;
  destination: string;
  result: PreflightResult;
}

/** Raised when a destination is definitively unusable, before any step has started. */
export class PreflightFailedError extends Error {
  constructor(readonly outcomes: readonly PreflightOutcome[]) {
    const failures = outcomes.filter((outcome) => outcome.result.status === "failed");
    super(
      [
        "Preflight failed — nothing was run.",
        ...failures.map(
          (outcome) =>
            `• ${outcome.destination}: ${outcome.result.status === "failed" ? outcome.result.message : ""}`,
        ),
      ].join("\n"),
    );
    this.name = "PreflightFailedError";
  }
}

const preflightRegistry = (providers: readonly ProviderDefinition<ProviderServices>[]) => {
  const checks: Record<string, PreflightCheck<ProviderServices>> = {};
  for (const provider of providers) Object.assign(checks, provider.preflights);
  return checks;
};

export interface PreflightScope {
  workflow: Workflow;
  config: ReleaseConfig;
  providers: readonly ProviderDefinition<ProviderServices>[];
  registry: ReleaseRegistry;
  connectionRequirements: readonly WorkflowConnectionRequirement[];
}

type WorkflowStep = Workflow["steps"][number];

const stepUsesAlias = (step: WorkflowStep, alias: string) =>
  Object.values(step.with ?? {}).includes(alias);

interface ConnectionTarget {
  alias: string;
  providerId: string;
  label: string;
  /** The first step that uses the connection; a failure is reported on it. */
  step: WorkflowStep;
  test: ConnectionTestDefinition<ProviderServices>;
}

/**
 * Phase 1: every connection the run needs and its provider can test, once each. This is the same
 * test as the Connections page's Test button, so a connection is checked in one place only.
 */
const connectionTargets = ({
  workflow,
  providers,
  connectionRequirements,
}: PreflightScope): ConnectionTarget[] =>
  connectionRequirements.flatMap((requirement) => {
    if (!requirement.required || !requirement.providerId) return [];
    const test = findConnectionTest(
      providers.filter((provider) => provider.id === requirement.providerId),
      requirement.providerId,
    );
    const step = workflow.steps.find((candidate) => stepUsesAlias(candidate, requirement.alias));
    if (!test || !step) return [];
    return [
      {
        alias: requirement.alias,
        providerId: requirement.providerId,
        label: `${requirement.integrationName ?? requirement.providerId} (${requirement.alias})`,
        step,
        test,
      },
    ];
  });

interface PreflightTarget {
  step: WorkflowStep;
  destinationId: string;
  destination: string;
  check: PreflightCheck<ProviderServices>;
}

/**
 * Phase 2: what is left to check about a destination or source once its connection is known good.
 * A destination is checked once however many slots it has.
 */
const preflightTargets = ({ workflow, config, providers, registry }: PreflightScope) => {
  const checks = preflightRegistry(providers);
  const seen = new Set<string>();
  const targets: PreflightTarget[] = [];
  for (const step of workflow.steps) {
    const check = checks[step.uses];
    if (!check) continue;
    // A source step (no delivery) is checked under its own step id and label.
    const destinationId = step.delivery?.destinationId ?? step.id;
    const key = `${step.uses}\0${destinationId}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const configured = config.destinations.find((candidate) => candidate.id === destinationId);
    const label =
      registry.destinations.find((candidate) => candidate.id === configured?.provider)?.label ??
      (step.delivery
        ? destinationId
        : (providers.find((provider) => provider.preflights?.[step.uses])?.name ?? step.uses));
    targets.push({
      step,
      check,
      destinationId,
      destination: configured?.name ? `${label} — ${configured.name}` : label,
    });
  }
  return targets;
};

const connectionPhaseId = (alias: string) => `connection-${alias}`;
const destinationPhaseId = (destinationId: string) => `destination-${destinationId}`;

/** What a real run would check first, for `--dry-run` to report without checking it. */
export const listPreflightDestinations = (scope: PreflightScope): string[] => [
  ...connectionTargets(scope).map((target) => target.label),
  ...preflightTargets(scope).map((target) => target.destination),
];

/**
 * The run's first step, in which every check below appears as a phase. Without any check there is
 * no step. The step and its phases are known before the run starts, so a host can list them.
 */
export const preflightStep = (scope: PreflightScope): WorkflowStep | undefined => {
  const phases = [
    ...connectionTargets(scope).map((target) => ({
      id: connectionPhaseId(target.alias),
      title: `Check connection · ${target.label}`,
    })),
    ...preflightTargets(scope).map((target) => ({
      id: destinationPhaseId(target.destinationId),
      title: `Check destination · ${target.destination}`,
    })),
  ];
  return phases.length ? { id: PREFLIGHT_STEP_ID, uses: PREFLIGHT_TASK_ID, phases } : undefined;
};

/** The workflow with the preflight step first; every other step waits for it. */
export const withPreflightStep = (workflow: Workflow, scope: PreflightScope): Workflow => {
  const step = preflightStep(scope);
  if (!step) return workflow;
  return {
    ...workflow,
    steps: [
      step,
      ...workflow.steps.map((candidate) => ({
        ...candidate,
        needs: [...(candidate.needs ?? []), PREFLIGHT_STEP_ID],
      })),
    ],
  };
};

/** Whether a run goes without its preflight: the run's own option or the workflow's setting. */
export const preflightSkipped = (
  config: ReleaseConfig,
  options: { skipPreflight?: boolean },
): boolean => options.skipPreflight === true || config.settings?.checkDestinations === false;

/** The workflow a run executes: the planned one, led by its preflight step unless skipped. */
export const workflowForRun = (
  prepared: Omit<PreflightScope, "providers">,
  providers: PreflightScope["providers"],
  options: { skipPreflight?: boolean },
): Workflow =>
  preflightSkipped(prepared.config, options)
    ? prepared.workflow
    : withPreflightStep(prepared.workflow, { ...prepared, providers });

const destinationOf = (step: WorkflowStep) => step.delivery?.destinationId ?? step.id;

const unverified = (error: unknown, valueResolver: WorkflowValueResolver): PreflightResult => {
  const reason = error instanceof Error ? error.message : String(error);
  return { status: "unverifiable", reason: valueResolver.redactString(reason) };
};

/** How a host shows each check while it runs; without it the checks just run. */
export interface PreflightHooks {
  /** Runs one check as the named phase, passing it a way to report progress. */
  track?: (
    phaseId: string,
    work: (
      report: (progress: ConnectionTestProgress) => void,
    ) => Promise<PreflightResult | undefined>,
  ) => Promise<PreflightResult | undefined>;
  /** A check that did not need to run, and why. */
  skipped?: (phaseId: string, reason: string) => void | Promise<void>;
  /** A connection's test finished; the host can remember the result for the Connections list. */
  connectionTested?: (
    connection: { pluginName: string; values: Record<string, string> },
    result: PreflightResult,
  ) => void | Promise<void>;
}

/**
 * Runs every read-only check a run needs, each exactly once, all before any other step: first the
 * connections it uses, in parallel, then what remains of each destination, in parallel, skipping
 * destinations whose connection already failed. Checks that throw count as unverifiable; they never
 * block.
 */
export const runPreflights = async ({
  valueResolver,
  services,
  signal,
  hooks = {},
  ...scope
}: PreflightScope & RunPreflightsInput & { hooks?: PreflightHooks }): Promise<
  PreflightOutcome[]
> => {
  const track: NonNullable<PreflightHooks["track"]> = hooks.track ?? ((_, work) => work(() => {}));

  // Aliases that resolve to the same credentials are one connection.
  const unique = new Map<string, ConnectionTarget>();
  const keyOf = new Map<string, string>();
  const connectionRuns: Array<{ target: ConnectionTarget; key: string }> = [];
  for (const target of connectionTargets(scope)) {
    const values = valueResolver.connectionValues[target.alias];
    if (!values) {
      await hooks.skipped?.(
        connectionPhaseId(target.alias),
        "This connection has no values to check.",
      );
      continue;
    }
    const key = JSON.stringify([
      target.providerId,
      Object.entries(values).sort(([a], [b]) => a.localeCompare(b)),
    ]);
    keyOf.set(target.alias, key);
    const first = unique.get(key);
    if (first) {
      await hooks.skipped?.(connectionPhaseId(target.alias), `Same connection as ${first.label}.`);
      continue;
    }
    unique.set(key, target);
    connectionRuns.push({ target, key });
  }

  const connectionOutcomes = await Promise.all(
    connectionRuns.map(async ({ target, key }) => {
      const base = {
        stepId: target.step.id,
        destinationId: destinationOf(target.step),
        destination: target.label,
      };
      const result = await track(connectionPhaseId(target.alias), (report) =>
        runConnectionTest(target.test, {
          values: valueResolver.connectionValues[target.alias],
          services,
          signal,
          report,
        }).catch((error: unknown) => unverified(error, valueResolver)),
      );
      if (result) {
        await hooks.connectionTested?.(
          { pluginName: target.providerId, values: valueResolver.connectionValues[target.alias] },
          result,
        );
      }
      return { key, outcome: { ...base, result: result ?? { status: "verified" as const } } };
    }),
  );
  const failedKeys = new Set(
    connectionOutcomes
      .filter(({ outcome }) => outcome.result.status === "failed")
      .map(({ key }) => key),
  );
  const failedAliases = new Set(
    [...keyOf].filter(([, key]) => failedKeys.has(key)).map(([alias]) => alias),
  );

  const targetOutcomes = await Promise.all(
    preflightTargets(scope).map(async ({ step, check, destinationId, destination }) => {
      const phaseId = destinationPhaseId(destinationId);
      if ([...failedAliases].some((alias) => stepUsesAlias(step, alias))) {
        await hooks.skipped?.(phaseId, "Its connection failed.");
        return undefined;
      }
      const base = { stepId: step.id, destinationId, destination };
      const result = await track(phaseId, async () => {
        try {
          return await check({
            inputs: valueResolver.resolveInputs(step, {}),
            connectionValues: valueResolver.connectionValues,
            services,
            signal,
          });
        } catch (error) {
          return unverified(error, valueResolver);
        }
      });
      return result ? { ...base, result } : undefined;
    }),
  );
  return [
    ...connectionOutcomes.map(({ outcome }) => outcome),
    ...targetOutcomes.filter((outcome): outcome is PreflightOutcome => outcome !== undefined),
  ];
};
