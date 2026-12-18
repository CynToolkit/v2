import { randomBytes } from "node:crypto";
import { chmodSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { agentPairingTtlMinutes } from "@pipelab/constants";
import { isAgentPublicKey, type AgentPublicKey } from "@pipelab/shared";

/** An editor the owner approved. `id` is the key's thumbprint. */
export interface PairedEditor {
  id: string;
  name: string;
  origin: string;
  publicKey: AgentPublicKey;
  pairedAt: number;
  lastSeenAt?: number;
}

/** An editor waiting for the owner's approval. */
export interface PairingRequest {
  id: string;
  /** The thumbprint the editor will be known by once approved. */
  keyId: string;
  name: string;
  origin: string;
  publicKey: AgentPublicKey;
  /** What the owner compares with the editor's screen. */
  code: string;
  /** Display only: where the request seems to come from. */
  from: string;
  createdAt: number;
  expiresAt: number;
}

export type PairingOutcome = "pending" | "approved" | "rejected" | "expired";

interface PairedEditorsFile {
  version: 1;
  editors: PairedEditor[];
  requests: PairingRequest[];
}

export const pairedEditorsFileName = "paired-editors.json";
const maxPendingRequests = 5;

export class PairedEditorError extends Error {}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

const isEditor = (value: unknown): value is PairedEditor =>
  isRecord(value) &&
  typeof value.id === "string" &&
  typeof value.name === "string" &&
  typeof value.origin === "string" &&
  typeof value.pairedAt === "number" &&
  isAgentPublicKey(value.publicKey);

const isRequest = (value: unknown): value is PairingRequest =>
  isRecord(value) &&
  typeof value.id === "string" &&
  typeof value.keyId === "string" &&
  typeof value.name === "string" &&
  typeof value.origin === "string" &&
  typeof value.code === "string" &&
  typeof value.from === "string" &&
  typeof value.createdAt === "number" &&
  typeof value.expiresAt === "number" &&
  isAgentPublicKey(value.publicKey);

/**
 * The editors an agent trusts and the requests waiting for approval, in one file in its user data.
 * `serve` and `pair` are separate processes that share it, so every change is read, modified and
 * replaced atomically in one synchronous step; the file is private to the user running the agent.
 */
export class PairedEditorStore {
  readonly file: string;

  constructor(
    userDataPath: string,
    private readonly now: () => number = Date.now,
  ) {
    this.file = join(userDataPath, pairedEditorsFileName);
  }

  private read(): PairedEditorsFile {
    if (!existsSync(this.file)) return { version: 1, editors: [], requests: [] };
    let parsed: unknown;
    try {
      parsed = JSON.parse(readFileSync(this.file, "utf8"));
    } catch {
      throw new PairedEditorError(`${this.file} is not valid JSON. Fix or remove it.`);
    }
    if (!isRecord(parsed) || parsed.version !== 1)
      throw new PairedEditorError(`${this.file} has an unsupported format.`);
    const now = this.now();
    return {
      version: 1,
      editors: Array.isArray(parsed.editors) ? parsed.editors.filter(isEditor) : [],
      requests: Array.isArray(parsed.requests)
        ? parsed.requests.filter(isRequest).filter((request) => request.expiresAt > now)
        : [],
    };
  }

  private write(data: PairedEditorsFile): void {
    mkdirSync(dirname(this.file), { recursive: true });
    const temporary = `${this.file}.${process.pid}.tmp`;
    writeFileSync(temporary, `${JSON.stringify(data, null, 2)}\n`, { mode: 0o600 });
    chmodSync(temporary, 0o600);
    renameSync(temporary, this.file);
  }

  list(): PairedEditor[] {
    return this.read().editors;
  }

  requests(): PairingRequest[] {
    return this.read().requests;
  }

  find(keyId: string, origin: string): PairedEditor | undefined {
    return this.read().editors.find((editor) => editor.id === keyId && editor.origin === origin);
  }

  /** Records that an approved editor connected. */
  touch(keyId: string): void {
    const data = this.read();
    const editor = data.editors.find((candidate) => candidate.id === keyId);
    if (!editor) return;
    editor.lastSeenAt = this.now();
    this.write(data);
  }

  /** Returns undefined when too many requests are already waiting. */
  addRequest(
    input: Pick<PairingRequest, "keyId" | "name" | "origin" | "publicKey" | "code" | "from">,
  ): PairingRequest | undefined {
    const data = this.read();
    // A new request from the same key replaces its previous one.
    data.requests = data.requests.filter((request) => request.keyId !== input.keyId);
    if (data.requests.length >= maxPendingRequests) return undefined;
    const createdAt = this.now();
    const request: PairingRequest = {
      ...input,
      id: randomBytes(4).toString("hex"),
      createdAt,
      expiresAt: createdAt + agentPairingTtlMinutes * 60_000,
    };
    data.requests.push(request);
    this.write(data);
    return request;
  }

  /** Withdraws a request, for example because the editor closed its dialog. */
  cancel(requestId: string): void {
    const data = this.read();
    const remaining = data.requests.filter((request) => request.id !== requestId);
    if (remaining.length !== data.requests.length) this.write({ ...data, requests: remaining });
  }

  /** What became of `request`, as seen by the process that is waiting on it. */
  outcome(request: PairingRequest): PairingOutcome {
    const data = this.read();
    if (
      data.editors.some(
        (editor) => editor.id === request.keyId && editor.pairedAt >= request.createdAt,
      )
    )
      return "approved";
    if (data.requests.some((candidate) => candidate.id === request.id)) return "pending";
    return this.now() >= request.expiresAt ? "expired" : "rejected";
  }

  approve(idOrPrefix: string): PairedEditor {
    const data = this.read();
    const request = pickOne(data.requests, idOrPrefix, "pairing request");
    const editor: PairedEditor = {
      id: request.keyId,
      name: request.name,
      origin: request.origin,
      publicKey: request.publicKey,
      pairedAt: this.now(),
    };
    this.write({
      version: 1,
      editors: [...data.editors.filter((existing) => existing.id !== editor.id), editor],
      requests: data.requests.filter((candidate) => candidate.id !== request.id),
    });
    return editor;
  }

  deny(idOrPrefix: string): PairingRequest {
    const data = this.read();
    const request = pickOne(data.requests, idOrPrefix, "pairing request");
    this.write({
      ...data,
      requests: data.requests.filter((candidate) => candidate.id !== request.id),
    });
    return request;
  }

  revoke(idOrPrefix: string): PairedEditor {
    const data = this.read();
    const editor = pickOne(data.editors, idOrPrefix, "paired editor");
    this.write({
      ...data,
      editors: data.editors.filter((candidate) => candidate.id !== editor.id),
    });
    return editor;
  }
}

/** The single entry whose id starts with `idOrPrefix`. */
const pickOne = <T extends { id: string }>(items: T[], idOrPrefix: string, label: string): T => {
  const matches = idOrPrefix ? items.filter((item) => item.id.startsWith(idOrPrefix)) : [];
  if (matches.length === 1) return matches[0];
  throw new PairedEditorError(
    matches.length > 1
      ? `"${idOrPrefix}" matches several ${label}s; give more characters.`
      : `No ${label} matches "${idOrPrefix}".`,
  );
};
