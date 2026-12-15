import type {
  ConnectionTest,
  ConnectionTestDefinition,
  ConnectionTestPrompt,
  ConnectionTestProgress,
  PreflightResult,
  ProviderDefinition,
} from "@pipelab/shared";
import type { PipelabContext } from "../context";
import type { ProviderServices } from "../workflow-tasks";
import type { ConnectionTestInput } from "@pipelab/shared";

/** The check itself, after any installation, must answer within this. */
const CONNECTION_TEST_TIMEOUT_MS = 40_000;

const REDACTION = "***";

export const redact = (text: string, values: Record<string, string>): string => {
  let result = text;
  for (const value of Object.values(values)) {
    const secret = value.trim();
    if (secret.length >= 4) result = result.split(secret).join(REDACTION);
  }
  return result;
};

const redactResult = (result: PreflightResult, values: Record<string, string>): PreflightResult => {
  if (result.status === "failed")
    return { status: "failed", message: redact(result.message, values) };
  if (result.status === "unverifiable")
    return { status: "unverifiable", reason: redact(result.reason, values) };
  return result;
};

/** A provider's connection test for `pluginName`, whether it is a bare function or has a prepare step. */
export const findConnectionTest = <TServices>(
  providers: readonly ProviderDefinition<TServices>[],
  pluginName: string,
): ConnectionTestDefinition<TServices> | undefined => {
  const entry = providers.find((provider) => provider.connectionTests?.[pluginName])
    ?.connectionTests?.[pluginName];
  if (!entry) return undefined;
  return typeof entry === "function" ? { test: entry as ConnectionTest<TServices> } : entry;
};

/**
 * Runs a connection test: first what it needs installed, reporting progress with no time limit,
 * then the check itself, under its own timeout. The same code serves the Test button and a run's
 * preflight.
 */
export const runConnectionTest = async <TServices>(
  definition: ConnectionTestDefinition<TServices>,
  {
    values,
    services,
    signal,
    report,
    interactive = false,
    prompt,
    timeoutMs = CONNECTION_TEST_TIMEOUT_MS,
  }: {
    values: Record<string, string>;
    /** The Test button: a person is present, so the setup may ask them to sign in. */
    interactive?: boolean;
    /** How the setup may ask the person to sign in; only for a host that has someone at a screen. */
    prompt?: ConnectionTestPrompt;
    services: TServices;
    signal?: AbortSignal;
    report?: (progress: ConnectionTestProgress) => void;
    timeoutMs?: number;
  },
): Promise<PreflightResult> => {
  try {
    await definition.prepare?.({
      values,
      interactive,
      services,
      signal,
      report: report ?? (() => undefined),
      prompt: interactive ? prompt : undefined,
    });
  } catch (error) {
    if (signal?.aborted) throw error;
    const reason = error instanceof Error ? error.message : String(error);
    return { status: "unverifiable", reason: redact(reason, values) || "The setup failed." };
  }
  const timeout = AbortSignal.timeout(timeoutMs);
  const checkSignal = signal ? AbortSignal.any([signal, timeout]) : timeout;
  const timedOut = new Promise<PreflightResult>((resolve) =>
    timeout.addEventListener(
      "abort",
      () => resolve({ status: "unverifiable", reason: "The connection test timed out." }),
      { once: true },
    ),
  );
  try {
    return redactResult(
      await Promise.race([definition.test({ values, services, signal: checkSignal }), timedOut]),
      values,
    );
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    return { status: "unverifiable", reason: redact(reason, values) || "The test failed." };
  }
};

/**
 * Runs a provider's read-only credential check for one connection. Never throws: unsupported
 * types, timeouts and crashes are all `unverifiable`.
 */
/** Services for a check that only needs `context`; the run-scoped ones do not exist outside a run. */
export const contextOnlyServices = (
  context: PipelabContext,
  activity: string,
): ProviderServices => {
  const unavailable = (name: string): never => {
    throw new Error(`${name} is not available while ${activity}.`);
  };
  return {
    context,
    get executables() {
      return unavailable("Run executables");
    },
    get run() {
      return unavailable("Run identifiers");
    },
    get workflowCachePath() {
      return unavailable("The workflow cache path");
    },
  };
};

export const testConnection = async (
  providers: readonly ProviderDefinition<ProviderServices>[],
  context: PipelabContext,
  request: ConnectionTestInput,
  options: {
    report?: (progress: ConnectionTestProgress) => void;
    interactive?: boolean;
    prompt?: ConnectionTestPrompt;
    signal?: AbortSignal;
    timeoutMs?: number;
  } = {},
): Promise<PreflightResult> => {
  const definition = findConnectionTest(providers, request.pluginName);
  if (!definition)
    return { status: "unverifiable", reason: "This connection type cannot be tested." };
  const services = contextOnlyServices(context, "testing a connection");
  return runConnectionTest(definition, {
    values: request.values ?? {},
    services,
    ...options,
  });
};
