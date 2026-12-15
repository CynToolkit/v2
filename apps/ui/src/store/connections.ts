import { defineStore } from "pinia";
import type { Connection, ConnectionsConfig, WorkflowConnectionBinding } from "@pipelab/shared";
import { watch } from "vue";
import { useAuth } from "./auth";
import { useConnectionsConfig } from "@renderer/composables/useConfig";
import { useAgentAvailability } from "@renderer/composables/useAgentAvailability";
import { createConnectionRecord } from "../utils/connection-record";
import type { ConnectionDraft } from "../utils/release-connection-bindings.types";

export const useConnectionsStore = defineStore("connections", () => {
  const auth = useAuth();
  const agent = useAgentAvailability();
  const {
    data: connectionsState,
    load,
    save,
    status,
    error,
    loaded,
    requested,
  } = useConnectionsConfig();

  const init = async () => {
    await load();
  };

  const updateConnections = async (_connections: ConnectionsConfig) => {
    await save(_connections);
  };

  /**
   * Saves a connection added from a draft, the one way every dialog does it. `bind` receives the new
   * connection's id and the current workflow bindings, for a caller that also binds it to a workflow.
   */
  const addConnection = async (
    draft: ConnectionDraft,
    bind?: (id: string, bindings: WorkflowConnectionBinding[]) => WorkflowConnectionBinding[],
  ): Promise<Connection> => {
    const config: ConnectionsConfig = connectionsState.value ?? {
      version: "1.0.0",
      connections: [],
    };
    const record = createConnectionRecord(draft);
    const bindings = config.workflowBindings ?? [];
    await save({
      ...config,
      connections: [...config.connections, record],
      workflowBindings: bind ? bind(record.id, bindings) : config.workflowBindings,
    });
    return record;
  };

  watch([() => auth.user, agent.isReady], ([user, ready], previous) => {
    if (requested.value && ready && (user !== previous?.[0] || !previous?.[1])) {
      void load(user !== previous?.[0]).catch(() => undefined);
    }
  });

  return {
    init,
    updateConnections,
    addConnection,
    connections: connectionsState,
    load,
    status,
    error,
    loaded,
    requested,
  };
});
