import type {
  ConnectionDiscoverInput,
  ConnectionDiscoveryResult,
  ProviderDefinition,
} from "@pipelab/shared";
import type { PipelabContext } from "../context";
import type { ProviderServices } from "../workflow-tasks";
import { redact } from "./connection-test";

const DISCOVERY_TIMEOUT_MS = 30_000;

/**
 * Asks a provider what one connection can reach, so the editor can offer it as choices. Read-only
 * and never throws: a provider without discovery, a timeout or a crash is `unavailable`, and the
 * fields stay manual. The connection's values only live for this call and are scrubbed from any
 * message that comes back.
 */
export const discoverConnection = async (
  providers: readonly ProviderDefinition<ProviderServices>[],
  context: PipelabContext,
  request: ConnectionDiscoverInput,
  signal?: AbortSignal,
): Promise<ConnectionDiscoveryResult> => {
  const discover = providers.find((provider) => provider.connectionDiscovery?.[request.pluginName])
    ?.connectionDiscovery?.[request.pluginName];
  if (!discover)
    return {
      status: "unavailable",
      kind: "not-configured",
      reason: "This connection type cannot list what it can reach.",
    };
  const values = request.values ?? {};
  // Discovery only uses `context`; the run-scoped services do not exist outside a run.
  const unavailable = (name: string): never => {
    throw new Error(`${name} is not available while discovering a connection.`);
  };
  const services: ProviderServices = {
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
  const timeout = AbortSignal.timeout(DISCOVERY_TIMEOUT_MS);
  try {
    return await discover({
      values,
      scope: request.scope ?? {},
      services,
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    });
  } catch (error) {
    return {
      status: "unavailable",
      kind: "failed",
      reason: redact(
        timeout.aborted
          ? "The lookup timed out."
          : error instanceof Error
            ? error.message
            : "The lookup failed.",
        values,
      ),
    };
  }
};
