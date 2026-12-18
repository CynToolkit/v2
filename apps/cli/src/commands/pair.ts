import {
  PairedEditorError,
  PairedEditorStore,
  askYesNo,
  describePairingRequest,
  type PairingRequest,
} from "@pipelab/core-node";
import { CliError, writeJson } from "../output";
import { ink, printTable } from "../terminal";
import { getDefaultUserDataPath } from "../paths";
import type { UserDataOptions } from "./options.types";

interface PairOptions extends UserDataOptions {
  yes?: boolean;
}

const openStore = (options: UserDataOptions) =>
  new PairedEditorStore(options.userData || getDefaultUserDataPath());

/** Store failures (an unknown id, a damaged file) are the user's input, not crashes. */
const guarded = <T>(action: () => T): T => {
  try {
    return action();
  } catch (error) {
    if (error instanceof PairedEditorError) throw new CliError("INVALID_ARGUMENTS", error.message);
    throw error;
  }
};

const formatTime = (time: number | undefined) => (time ? new Date(time).toLocaleString() : "never");

export function listPairedCommand(options: UserDataOptions) {
  const store = openStore(options);
  const { requests, editors } = guarded(() => ({
    requests: store.requests(),
    editors: store.list(),
  }));
  if (options.json)
    return writeJson({
      requests: requests.map(({ publicKey: _publicKey, ...request }) => request),
      editors: editors.map(({ publicKey: _publicKey, ...editor }) => editor),
    });

  console.log(ink("Waiting for approval", "bold"));
  if (requests.length === 0) console.log("  None.");
  else
    printTable(
      ["REQUEST", "EDITOR", "ORIGIN", "FROM", "CODE"],
      requests.map((request) => [
        request.id,
        request.name,
        request.origin,
        request.from,
        request.code,
      ]),
    );
  console.log(`\n${ink("Paired editors", "bold")}`);
  if (editors.length === 0) console.log("  None.");
  else
    printTable(
      ["ID", "EDITOR", "ORIGIN", "PAIRED", "LAST USED"],
      editors.map((editor) => [
        editor.id.slice(0, 8),
        editor.name,
        editor.origin,
        formatTime(editor.pairedAt),
        formatTime(editor.lastSeenAt),
      ]),
    );
}

function pickRequest(store: PairedEditorStore, id: string | undefined): PairingRequest {
  const requests = guarded(() => store.requests());
  if (id) {
    const matches = requests.filter((request) => request.id.startsWith(id));
    if (matches.length === 1) return matches[0];
    throw new CliError(
      "INVALID_ARGUMENTS",
      matches.length ? `"${id}" matches several requests.` : `No pairing request matches "${id}".`,
    );
  }
  if (requests.length === 1) return requests[0];
  throw new CliError(
    "INVALID_ARGUMENTS",
    requests.length
      ? "Several editors are waiting: pass the request id from `pipelab pair`."
      : "No editor is waiting to pair. Choose “Connect an agent” in the editor first.",
  );
}

export async function approvePairCommand(id: string | undefined, options: PairOptions) {
  const store = openStore(options);
  const request = pickRequest(store, id);
  console.log(`${describePairingRequest(request)}\n`);
  if (!options.yes) {
    if (!process.stdin.isTTY)
      throw new CliError(
        "INTERACTION_REQUIRED",
        "Compare the code with the editor, then run this in a terminal or pass --yes.",
      );
    if (!(await askYesNo("The editor shows this exact code. Approve it?"))) {
      console.log("Not approved.");
      return;
    }
  }
  const editor = guarded(() => store.approve(request.id));
  console.log(`Paired with ${editor.name} (${editor.origin}).`);
}

export function denyPairCommand(id: string, options: UserDataOptions) {
  const store = openStore(options);
  const request = guarded(() => store.deny(id));
  console.log(`Declined the request from ${request.name} (${request.origin}).`);
}

export function revokePairCommand(id: string, options: UserDataOptions) {
  const editor = guarded(() => openStore(options).revoke(id));
  console.log(
    `Revoked ${editor.name} (${editor.origin}). It can no longer connect, and any open connection ends within seconds.`,
  );
}
