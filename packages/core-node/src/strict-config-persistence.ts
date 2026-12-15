import {
  useLogger,
  defaultConnections,
  defaultFileRepo,
  parseConnectionsConfig,
  parseFileRepo,
  type ConnectionsConfig,
  type FileRepo,
} from "@pipelab/shared";
import type { PipelabContext } from "./context";
import { loadJsonOrRecover, writeJsonFileAtomically } from "./utils/atomic-json";
import {
  getConnectionSecretKey,
  hasPlaintextSecrets,
  plaintextSecretIds,
  hasSealedSecrets,
  sealConnections,
  unsealConnections,
} from "./utils/connection-secrets";
import { serializeFileMutation } from "./release-persistence-lock";

export const loadStrictProjects = (context: PipelabContext): Promise<FileRepo> =>
  loadJsonOrRecover({
    label: "Projects",
    path: context.getProjectsPath(),
    parse: parseFileRepo,
    fallback: defaultFileRepo,
  });

export const saveStrictProjects = async (
  context: PipelabContext,
  value: FileRepo,
): Promise<void> => {
  await serializeFileMutation(context.getProjectsPath(), async () => {
    const next = parseFileRepo(value);
    const current = await loadStrictProjects(context);
    for (const workflow of current.workflows || [])
      if (!next.projects.some((project) => project.id === workflow.project))
        throw new Error(
          `Project '${workflow.project}' cannot be deleted while workflow '${workflow.id}' references it.`,
        );
    if (JSON.stringify(current.workflows || []) !== JSON.stringify(next.workflows || []))
      throw new Error("Workflow index entries can only be changed through ReleasePersistence.");
    await writeJsonFileAtomically(context.getProjectsPath(), next);
  });
};

const readConnectionsFile = (context: PipelabContext) =>
  loadJsonOrRecover({
    label: "Connections",
    path: context.getConnectionsPath(),
    parse: parseConnectionsConfig,
    fallback: defaultConnections,
    mode: 0o600,
  });

/** Thrown instead of writing values that would be readable on disk, until the user agrees. */
export class PlaintextConsentRequired extends Error {
  constructor() {
    super("The operating system credential store is unavailable.");
  }
}

/**
 * Writes connections sealed with the keyring key. Without a keyring, the values go to a user-only
 * plaintext file, which needs `allowPlaintext` unless every connection with values already was.
 */
const writeConnectionsFile = async (
  context: PipelabContext,
  value: ConnectionsConfig,
  { allowPlaintext = false }: { allowPlaintext?: boolean } = {},
) => {
  const path = context.getConnectionsPath();
  const key = hasPlaintextSecrets(value) ? await getConnectionSecretKey(path, true) : null;
  if (!key && hasPlaintextSecrets(value)) {
    if (!allowPlaintext) {
      const stored = new Set(plaintextSecretIds(await readConnectionsFile(context)));
      if (plaintextSecretIds(value).some((id) => !stored.has(id)))
        throw new PlaintextConsentRequired();
    }
    useLogger()
      .logger()
      .warn(
        "[Connections] The operating system credential store is unavailable; saved connection values are kept in a user-only file instead.",
      );
  }
  await writeJsonFileAtomically(
    path,
    parseConnectionsConfig(key ? sealConnections(value, key) : value),
    0o600,
  );
};

/**
 * Loads connections with their values decrypted. Existing plaintext values are
 * migrated to protected storage on first load when a credential store exists.
 */
export const loadStrictConnections = async (
  context: PipelabContext,
): Promise<ConnectionsConfig> => {
  const path = context.getConnectionsPath();
  const raw = await readConnectionsFile(context);
  const key = hasSealedSecrets(raw) ? await getConnectionSecretKey(path, false) : null;
  const config = unsealConnections(raw, key);
  if (hasPlaintextSecrets(raw) && (await getConnectionSecretKey(path, true))) {
    await serializeFileMutation(path, async () => {
      const current = await readConnectionsFile(context);
      if (hasPlaintextSecrets(current))
        await writeConnectionsFile(context, current, { allowPlaintext: true });
    });
  }
  return config;
};

export const saveStrictConnections = async (
  context: PipelabContext,
  value: ConnectionsConfig,
  options: { allowPlaintext?: boolean } = {},
): Promise<void> => {
  await serializeFileMutation(context.getConnectionsPath(), () =>
    writeConnectionsFile(context, parseConnectionsConfig(value), options),
  );
};
