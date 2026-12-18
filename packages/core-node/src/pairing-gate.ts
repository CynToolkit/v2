import { createPublicKey, randomBytes, verify } from "node:crypto";
import type { IncomingMessage } from "node:http";
import type { WebSocket } from "ws";
import { defaultHostedEditorOrigin, toOrigin } from "@pipelab/constants";
import {
  fromBase64Url,
  getHandshakePayload,
  getKeyId,
  getVerificationCode,
  isAgentPublicKey,
  toBase64Url,
  type AgentDeniedReason,
  type AgentHandshakeFrame,
  type AgentPublicKey,
} from "@pipelab/shared";
import type { PairedEditor, PairedEditorStore, PairingRequest } from "./paired-editors";

/** Origins that may pair: the hosted editor plus every `--allowed-origin`. */
export const resolvePairingOrigins = (allowedOrigins: string | string[] = []): string[] => {
  const origins = new Set([defaultHostedEditorOrigin]);
  for (const value of [allowedOrigins].flat()) {
    const origin = toOrigin(value);
    if (!origin)
      throw new Error("--allowed-origin must be an origin such as https://editor.example.");
    origins.add(origin);
  }
  return [...origins];
};

const verifySignature = (key: AgentPublicKey, payload: Uint8Array, signature: string): boolean => {
  try {
    return verify(
      "sha256",
      payload,
      { key: createPublicKey({ key, format: "jwk" }), dsaEncoding: "ieee-p1363" },
      fromBase64Url(signature),
    );
  } catch {
    return false;
  }
};

/** The editor's name goes to the owner's terminal: keep it short and free of control characters. */
const cleanLabel = (value: unknown, fallback: string): string => {
  const cleaned =
    typeof value === "string"
      ? [...value]
          .filter((character) => character >= " " && character !== "\u007f")
          .join("")
          .trim()
      : "";
  return cleaned.slice(0, 60) || fallback;
};

export interface PairingGateOptions {
  store: PairedEditorStore;
  origins: string[];
  /** Called when an editor asks to pair, so the owner can be told. */
  onRequest?: (request: PairingRequest) => void;
  /** Called when a request is no longer waiting, whatever the outcome. */
  onSettled?: (
    request: PairingRequest,
    outcome: "approved" | "rejected" | "expired" | "withdrawn",
  ) => void;
  /** How often a waiting request looks for the owner's decision. */
  pollMs?: number;
  /** How long a connection may take to introduce itself. */
  introductionMs?: number;
  /** How often an admitted connection checks it is still trusted. */
  revocationMs?: number;
}

const attemptWindowMs = 60_000;
const maxAttemptsPerWindow = 30;

/**
 * Admits editors from other origins: it challenges them, accepts those it already trusts, and
 * holds the others as pairing requests until the owner approves. An editor is never handed
 * anything, and cannot run anything, before it has proven its key.
 */
export class PairingGate {
  private readonly attempts = new Map<string, number[]>();

  constructor(private readonly options: PairingGateOptions) {}

  get origins(): string[] {
    return this.options.origins;
  }

  isPairingOrigin(origin: string | undefined): boolean {
    return origin !== undefined && this.options.origins.includes(origin);
  }

  private allowAttempt(address: string): boolean {
    const now = Date.now();
    const recent = (this.attempts.get(address) ?? []).filter(
      (time) => now - time < attemptWindowMs,
    );
    recent.push(now);
    this.attempts.set(address, recent);
    if (this.attempts.size > 1000) {
      for (const [key, times] of this.attempts)
        if (times.every((time) => now - time >= attemptWindowMs)) this.attempts.delete(key);
    }
    return recent.length <= maxAttemptsPerWindow;
  }

  /** Revoking an editor ends its open connection, not just its next one. */
  private closeWhenRevoked(ws: WebSocket, editor: PairedEditor): void {
    const timer = setInterval(() => {
      let trusted = false;
      try {
        trusted = Boolean(this.options.store.find(editor.id, editor.origin));
      } catch {
        // An unreadable list trusts nobody.
      }
      if (!trusted) ws.close(1008, "Revoked");
    }, this.options.revocationMs ?? 3000);
    timer.unref();
    ws.once("close", () => clearInterval(timer));
  }

  /** Resolves with the trusted editor once the connection is authenticated; closes it otherwise. */
  handshake(ws: WebSocket, request: IncomingMessage): Promise<PairedEditor | undefined> {
    const { store, pollMs = 1000, introductionMs = 10_000 } = this.options;
    const origin = request.headers.origin ?? "";
    const nonce = toBase64Url(randomBytes(32));
    const send = (frame: AgentHandshakeFrame) => {
      if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(frame));
    };

    return new Promise((resolve) => {
      let poll: NodeJS.Timeout | undefined;
      let waiting: PairingRequest | undefined;
      let finished = false;

      const finish = (editor?: PairedEditor, denied?: AgentDeniedReason) => {
        if (finished) return;
        finished = true;
        clearTimeout(introduction);
        clearInterval(poll);
        ws.off("message", onMessage);
        ws.off("close", onClose);
        if (editor) {
          send({ type: "handshake:ok" });
          this.closeWhenRevoked(ws, editor);
        } else {
          if (denied) send({ type: "handshake:denied", reason: denied });
          ws.close(1008, "Not authorized");
        }
        resolve(editor);
      };

      const onClose = () => {
        if (waiting) {
          store.cancel(waiting.id);
          this.options.onSettled?.(waiting, "withdrawn");
        }
        finished = true;
        clearTimeout(introduction);
        clearInterval(poll);
        resolve(undefined);
      };

      const introduction = setTimeout(() => finish(undefined, "invalid"), introductionMs);
      ws.on("close", onClose);
      ws.on("error", () => undefined);

      const onMessage = (data: Buffer) => {
        // Only the first frame counts: after it the connection is waiting on the owner.
        ws.off("message", onMessage);
        void this.handleFirstFrame(data, nonce, origin, request, finish, (pending) => {
          waiting = pending;
          clearTimeout(introduction);
          send({
            type: "handshake:pending",
            requestId: pending.id,
            code: pending.code,
            expiresAt: pending.expiresAt,
          });
          this.options.onRequest?.(pending);
          poll = setInterval(() => {
            try {
              const outcome = store.outcome(pending);
              if (outcome === "pending") return;
              this.options.onSettled?.(pending, outcome);
              waiting = undefined;
              if (outcome === "approved") {
                const editor = store.find(pending.keyId, pending.origin);
                if (editor) store.touch(editor.id);
                finish(editor, "invalid");
              } else finish(undefined, outcome);
            } catch {
              finish(undefined, "invalid");
            }
          }, pollMs);
        });
      };
      if (!this.allowAttempt(request.socket.remoteAddress ?? "unknown")) {
        finish(undefined, "rate-limited");
        return;
      }
      ws.on("message", onMessage);
      send({ type: "handshake", nonce });
    });
  }

  private async handleFirstFrame(
    data: Buffer,
    nonce: string,
    origin: string,
    request: IncomingMessage,
    finish: (editor?: PairedEditor, denied?: AgentDeniedReason) => void,
    hold: (pending: PairingRequest) => void,
  ): Promise<void> {
    const { store } = this.options;
    try {
      const frame: unknown = JSON.parse(data.toString());
      if (typeof frame !== "object" || frame === null || !("type" in frame))
        return finish(undefined, "invalid");
      const payload = getHandshakePayload(nonce, origin);

      if (frame.type === "handshake:auth") {
        const { keyId, signature } = frame as { keyId?: unknown; signature?: unknown };
        if (typeof keyId !== "string" || typeof signature !== "string")
          return finish(undefined, "invalid");
        const editor = store.find(keyId, origin);
        if (!editor) return finish(undefined, "unknown-key");
        if (!verifySignature(editor.publicKey, payload, signature))
          return finish(undefined, "invalid");
        store.touch(editor.id);
        return finish(editor);
      }

      if (frame.type === "handshake:pair") {
        const { publicKey, name, signature } = frame as {
          publicKey?: unknown;
          name?: unknown;
          signature?: unknown;
        };
        if (!isAgentPublicKey(publicKey) || typeof signature !== "string")
          return finish(undefined, "invalid");
        // The editor proves it holds the key it asks to have approved.
        if (!verifySignature(publicKey, payload, signature)) return finish(undefined, "invalid");
        const keyId = await getKeyId(publicKey);
        const known = store.find(keyId, origin);
        if (known) {
          store.touch(known.id);
          return finish(known);
        }
        const forwarded = request.headers["x-forwarded-for"];
        const pending = store.addRequest({
          keyId,
          name: cleanLabel(name, "Unnamed editor"),
          origin,
          publicKey,
          code: await getVerificationCode(keyId, nonce),
          from: cleanLabel(
            (Array.isArray(forwarded) ? forwarded[0] : forwarded?.split(",")[0]) ??
              request.socket.remoteAddress,
            "unknown address",
          ),
        });
        if (!pending) return finish(undefined, "rate-limited");
        return hold(pending);
      }

      return finish(undefined, "invalid");
    } catch {
      return finish(undefined, "invalid");
    }
  }
}
