import { nanoid } from "nanoid";
import type { Connection, IntegrationField } from "@pipelab/shared";
import type { ConnectionDraft } from "./release-connection-bindings.types";

/**
 * The saved connection for a draft, the same wherever it was added from. Values are kept exactly
 * as typed, since a password may legitimately start or end with a space. A few well-known field
 * keys are also copied to the fixed properties older connections and consumers read.
 */
export const createConnectionRecord = (draft: ConnectionDraft): Connection => {
  const value = (...keys: string[]) => {
    const key = keys.find((candidate) => draft.values[candidate]);
    return key ? draft.values[key] : undefined;
  };
  return {
    ...draft.values,
    id: nanoid(),
    pluginName: draft.integration,
    integrationName: draft.integrationName || undefined,
    name: draft.name.trim(),
    email: value("username", "email"),
    password: value("password"),
    apiKey: value("apiKey", "token", "key"),
    path: value("path", "sdk"),
    gameId: value("gameId"),
    createdAt: new Date().toISOString(),
    isDefault: false,
  };
};

/**
 * The starting value of each field of a new connection: empty, except a generated field, which gets
 * its own random id. The id is lowercase letters, digits and dashes, so it also works as a folder name.
 */
export const initialConnectionValues = (
  fields: readonly IntegrationField[],
): Record<string, string> =>
  Object.fromEntries(
    fields.map(({ key, generated }) => [key, generated === "id" ? crypto.randomUUID() : ""]),
  );
