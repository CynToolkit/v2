import { computed, readonly, ref } from "vue";
import { useWebSocketAPI } from "./websocket-client";
import type { AgentDeniedReason } from "@pipelab/shared";
import { websocketManager } from "./websocket-manager";
import { createAgentHandshake } from "./agent-handshake";
import { indexedDbAgentStore, type AgentRecord } from "./agent-credentials";
import { describeBrowser } from "./describe-browser";
import { parseAgentUrl } from "./agent-url";

export type AgentStatus = "offline" | "connecting" | "starting" | "ready";

/** Why the last attempt to reach an agent failed, when the agent said so. */
export type AgentFailure = AgentDeniedReason;

const lastAgentStorageKey = "pipelab:last-agent";

const status = ref<AgentStatus>("offline");
/** Set while an agent holds this browser's request for its owner to approve. */
const pairingRequest = ref<{ code: string } | undefined>();
const failure = ref<AgentFailure | undefined>();
const knownAgents = ref<string[]>([]);
let startPromise: Promise<void> | undefined;
let startupListenerRegistered = false;

const syncConnectionState = (state: typeof websocketManager.connectionState.value) => {
  if (state !== "connecting") pairingRequest.value = undefined;
  if (state === "connected") {
    if (status.value !== "ready") status.value = "starting";
  } else if (state === "connecting") {
    status.value = "connecting";
  } else {
    status.value = "offline";
  }
};

websocketManager.onStateChange(syncConnectionState);

const isReady = computed(() => status.value === "ready");

const ensureStartupListener = () => {
  if (startupListenerRegistered) return;
  startupListenerRegistered = true;
  const api = useWebSocketAPI();
  api.on("startup:progress", (event) => {
    if (event.type === "done" && websocketManager.connectionState.value === "connected") {
      status.value = "ready";
    }
  });
};

const connect = async (url?: string) => {
  ensureStartupListener();
  status.value = "connecting";
  try {
    await websocketManager.connect(url);
    syncConnectionState(websocketManager.connectionState.value);
  } catch (error) {
    status.value = "offline";
    throw error;
  }
};

const start = () => {
  if (startPromise) return startPromise;
  startPromise = connect().finally(() => {
    startPromise = undefined;
  });
  return startPromise;
};

const disconnect = () => websocketManager.disconnect();

/** The agent this browser connected to last, to offer it again. */
const getLastAgentUrl = (): string | undefined => {
  try {
    return localStorage.getItem(lastAgentStorageKey) ?? undefined;
  } catch {
    return undefined;
  }
};

const rememberAgent = (url: string) => {
  try {
    localStorage.setItem(lastAgentStorageKey, url);
  } catch {
    // Remembering the last agent is a convenience.
  }
};

const refreshAgents = async () => {
  knownAgents.value = (await indexedDbAgentStore.list().catch(() => [])).map(
    (record: AgentRecord) => record.url,
  );
};

/**
 * Connect to an agent on another machine or origin. The first time, the agent's owner has to
 * approve this browser; afterwards the key stored here is all it takes.
 */
const connectAgent = async (input: string, stored?: AgentRecord) => {
  const target = parseAgentUrl(input);
  if (!target.ok) throw new Error(`Not a usable agent address: ${target.reason}`);
  failure.value = undefined;
  pairingRequest.value = undefined;
  const known = stored ?? (await indexedDbAgentStore.get(target.url).catch(() => undefined));
  if (known) rememberAgent(target.url);
  ensureStartupListener();
  status.value = "connecting";
  const handshake = createAgentHandshake({
    origin: window.location.origin,
    name: describeBrowser(),
    stored: known,
    onPending: (code) => (pairingRequest.value = { code }),
    onPaired: async (record) => {
      await indexedDbAgentStore.put({ url: target.url, ...record });
      rememberAgent(target.url);
      await refreshAgents();
    },
    onDenied: async (reason) => {
      failure.value = reason;
      // The agent no longer trusts the key: forget it so the next attempt asks to pair again.
      if (reason === "unknown-key" && known) {
        await indexedDbAgentStore.remove(target.url).catch(() => undefined);
        await refreshAgents();
      }
    },
  });
  try {
    await websocketManager.connect(target.socketUrl, handshake);
    syncConnectionState(websocketManager.connectionState.value);
  } catch (error) {
    status.value = "offline";
    throw error;
  }
};

const forgetAgent = async (url: string) => {
  await indexedDbAgentStore.remove(url);
  await refreshAgents();
};

/** Reconnect to the agent this browser used last, if it is still paired with it. */
const resumeLastAgent = async () => {
  let url: string | null = null;
  try {
    url = localStorage.getItem(lastAgentStorageKey);
  } catch {
    return;
  }
  if (!url) return;
  const stored = await indexedDbAgentStore.get(url).catch(() => undefined);
  if (stored) await connectAgent(url, stored).catch(() => undefined);
};

export const useAgentAvailability = () => ({
  status: readonly(status),
  isReady,
  start,
  attach: (url: string) => connect(url),
  connectAgent: (url: string) => connectAgent(url),
  pairingRequest: readonly(pairingRequest),
  failure: readonly(failure),
  knownAgents: readonly(knownAgents),
  refreshAgents,
  forgetAgent,
  resumeLastAgent,
  getLastAgentUrl,
  disconnect,
  reconnect: () => connect(),
});
