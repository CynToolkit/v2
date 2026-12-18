import type { AgentPublicKey } from "@pipelab/shared";

/**
 * What this browser keeps for an agent it is paired with. The private key is a non-extractable
 * `CryptoKey`: scripts on the page can ask it to sign, but nothing can read or copy it.
 */
export interface AgentRecord {
  /** The agent's address, as `parseAgentUrl` normalises it. */
  url: string;
  keyId: string;
  privateKey: CryptoKey;
  publicKey: AgentPublicKey;
  pairedAt: number;
}

export interface AgentStore {
  list(): Promise<AgentRecord[]>;
  get(url: string): Promise<AgentRecord | undefined>;
  put(record: AgentRecord): Promise<void>;
  remove(url: string): Promise<void>;
}

const databaseName = "pipelab-agents";
const storeName = "agents";

const request = <T>(operation: IDBRequest<T>): Promise<T> =>
  new Promise((resolve, reject) => {
    operation.onsuccess = () => resolve(operation.result);
    operation.onerror = () => reject(operation.error);
  });

const openDatabase = (): Promise<IDBDatabase> =>
  new Promise((resolve, reject) => {
    const opening = indexedDB.open(databaseName, 1);
    opening.onupgradeneeded = () => opening.result.createObjectStore(storeName, { keyPath: "url" });
    opening.onsuccess = () => resolve(opening.result);
    opening.onerror = () => reject(opening.error);
  });

const inStore = async <T>(
  mode: IDBTransactionMode,
  operation: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> => {
  const database = await openDatabase();
  try {
    return await request(operation(database.transaction(storeName, mode).objectStore(storeName)));
  } finally {
    database.close();
  }
};

/** IndexedDB, because it can hold a `CryptoKey` without ever exposing its bytes. */
export const indexedDbAgentStore: AgentStore = {
  list: () => inStore("readonly", (store) => store.getAll() as IDBRequest<AgentRecord[]>),
  get: (url) =>
    inStore("readonly", (store) => store.get(url) as IDBRequest<AgentRecord | undefined>),
  put: async (record) => void (await inStore("readwrite", (store) => store.put(record))),
  remove: async (url) => void (await inStore("readwrite", (store) => store.delete(url))),
};
