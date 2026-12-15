import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import {
  connectionTestFingerprint,
  hashConnectionTestFingerprint,
  type ConnectionTestState,
  type PreflightResult,
} from "@pipelab/shared";
import type { PipelabContext } from "../context";

/** Hashes are small and a machine has few connections; this only stops the file growing forever. */
const MAX_STATES = 200;

const statesPath = (context: PipelabContext) => context.getConfigPath("connection-tests.json");

const isState = (value: unknown): value is ConnectionTestState => {
  if (typeof value !== "object" || value === null) return false;
  const { result, testedAt } = value as Partial<ConnectionTestState>;
  return (
    typeof testedAt === "number" &&
    typeof result === "object" &&
    result !== null &&
    (result.status === "verified" || result.status === "failed")
  );
};

const readStates = async (
  context: PipelabContext,
): Promise<Record<string, ConnectionTestState>> => {
  try {
    const parsed: unknown = JSON.parse(await readFile(statesPath(context), "utf8"));
    if (typeof parsed !== "object" || parsed === null) return {};
    return Object.fromEntries(Object.entries(parsed).filter(([, state]) => isState(state)));
  } catch {
    return {};
  }
};

/** Writes are queued so a run's parallel connection checks do not overwrite each other. */
let writing: Promise<unknown> = Promise.resolve();

/**
 * Remembers a connection's last definitive result under the hash of its values, so the
 * Connections list shows what the latest test or run preflight found. An unverifiable answer
 * (offline, timeout) says nothing new and keeps the previous state. Never throws.
 */
export const recordConnectionTest = (
  context: PipelabContext,
  pluginName: string,
  values: Record<string, string>,
  result: PreflightResult,
): Promise<void> => {
  if (result.status !== "verified" && result.status !== "failed") return Promise.resolve();
  const write = async () => {
    const hash = await hashConnectionTestFingerprint(connectionTestFingerprint(pluginName, values));
    if (!hash) return;
    const states = await readStates(context);
    delete states[hash];
    states[hash] = { result, testedAt: Date.now() };
    const kept = Object.entries(states).slice(-MAX_STATES);
    const path = statesPath(context);
    await mkdir(dirname(path), { recursive: true });
    const temporary = `${path}.${process.pid}.tmp`;
    await writeFile(temporary, JSON.stringify(Object.fromEntries(kept)));
    await rename(temporary, path);
  };
  const queued = writing.then(write, write).catch((): void => undefined);
  writing = queued;
  return queued;
};

/** The remembered results for the requested hashes. */
export const readConnectionTestStates = async (
  context: PipelabContext,
  hashes: readonly string[],
): Promise<Record<string, ConnectionTestState>> => {
  await writing;
  const states = await readStates(context);
  return Object.fromEntries(hashes.flatMap((hash) => (states[hash] ? [[hash, states[hash]]] : [])));
};
