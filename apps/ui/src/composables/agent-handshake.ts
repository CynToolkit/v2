import {
  getHandshakePayload,
  getKeyId,
  getVerificationCode,
  isAgentHandshakeFrame,
  toBase64Url,
  type AgentDeniedReason,
  type AgentHandshakeFrame,
  type AgentPublicKey,
} from "@pipelab/shared";
import type { AgentRecord } from "./agent-credentials";

/** Runs the agent's pairing conversation on a freshly opened socket; rejects when it fails. */
export type AgentHandshake = (socket: WebSocket) => Promise<void>;

/** The agent answered and said no. Reconnecting automatically would only repeat the question. */
export class AgentHandshakeError extends Error {
  constructor(readonly reason: AgentDeniedReason) {
    super(`The agent refused the connection: ${reason}`);
  }
}

const sign = async (privateKey: CryptoKey, nonce: string, origin: string): Promise<string> =>
  toBase64Url(
    new Uint8Array(
      await crypto.subtle.sign(
        { name: "ECDSA", hash: "SHA-256" },
        privateKey,
        getHandshakePayload(nonce, origin),
      ),
    ),
  );

/** A new key whose private half cannot be exported, ever. */
export const generateEditorKey = async () => {
  const pair = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, false, [
    "sign",
    "verify",
  ]);
  const jwk = await crypto.subtle.exportKey("jwk", pair.publicKey);
  const publicKey = { kty: "EC", crv: "P-256", x: jwk.x, y: jwk.y } as AgentPublicKey;
  return { privateKey: pair.privateKey, publicKey, keyId: await getKeyId(publicKey) };
};

/** The agent's handshake frames, one at a time; ends with an error when the socket closes. */
const readFrames = (socket: WebSocket) => {
  const queue: AgentHandshakeFrame[] = [];
  let waiting:
    | { resolve: (frame: AgentHandshakeFrame) => void; reject: (error: Error) => void }
    | undefined;
  let closed = false;

  const onMessage = (event: MessageEvent) => {
    try {
      const frame: unknown = JSON.parse(String(event.data));
      if (!isAgentHandshakeFrame(frame)) return;
      if (waiting) waiting.resolve(frame);
      else queue.push(frame);
      waiting = undefined;
    } catch {
      // Not a handshake frame.
    }
  };
  const onClose = () => {
    closed = true;
    waiting?.reject(new Error("The agent closed the connection."));
    waiting = undefined;
  };
  socket.addEventListener("message", onMessage);
  socket.addEventListener("close", onClose);

  return {
    next: () =>
      new Promise<AgentHandshakeFrame>((resolve, reject) => {
        const frame = queue.shift();
        if (frame) resolve(frame);
        else if (closed) reject(new Error("The agent closed the connection."));
        else waiting = { resolve, reject };
      }),
    stop: () => {
      socket.removeEventListener("message", onMessage);
      socket.removeEventListener("close", onClose);
    },
  };
};

export interface AgentHandshakeOptions {
  /** This page's origin: the agent only trusts a key for the origin it was approved for. */
  origin: string;
  /** Shown to the owner next to the request. */
  name: string;
  /** The key to prove, when this browser is already paired with the agent. */
  stored?: AgentRecord;
  /** The owner has to approve; `code` is what the agent shows too. */
  onPending?: (code: string) => void;
  /** The owner approved: keep this record, the next connections use it. Runs in the background. */
  onPaired?: (record: Omit<AgentRecord, "url">) => Promise<void> | void;
  /** The agent refused. */
  onDenied?: (reason: AgentDeniedReason) => void;
}

/**
 * Prove a key the agent trusts, or ask to be trusted. After an approval the same function keeps
 * working for reconnections, now with the approved key, so a lost connection never asks again.
 */
export const createAgentHandshake = (options: AgentHandshakeOptions): AgentHandshake => {
  let known: Pick<AgentRecord, "keyId" | "privateKey"> | undefined = options.stored;

  return async (socket) => {
    const frames = readFrames(socket);
    const send = (frame: AgentHandshakeFrame) => socket.send(JSON.stringify(frame));
    const finish = async () => {
      const answer = await frames.next();
      if (answer.type === "handshake:ok") return;
      if (answer.type === "handshake:denied") {
        options.onDenied?.(answer.reason);
        throw new AgentHandshakeError(answer.reason);
      }
      throw new AgentHandshakeError("invalid");
    };

    try {
      const hello = await frames.next();
      if (hello.type !== "handshake") throw new AgentHandshakeError("invalid");

      if (known) {
        send({
          type: "handshake:auth",
          keyId: known.keyId,
          signature: await sign(known.privateKey, hello.nonce, options.origin),
        });
        return await finish();
      }

      const key = await generateEditorKey();
      send({
        type: "handshake:pair",
        publicKey: key.publicKey,
        name: options.name,
        signature: await sign(key.privateKey, hello.nonce, options.origin),
      });
      const answer = await frames.next();
      if (answer.type === "handshake:pending") {
        // Computed here from this browser's own key, not copied from the agent's message.
        options.onPending?.(await getVerificationCode(key.keyId, hello.nonce));
        await finish();
      } else if (answer.type === "handshake:denied") {
        options.onDenied?.(answer.reason);
        throw new AgentHandshakeError(answer.reason);
      } else if (answer.type !== "handshake:ok") throw new AgentHandshakeError("invalid");

      known = key;
      // Not awaited: the agent starts sending its state as soon as it admits us, and the
      // connection must be marked open before that, not after a database write.
      void Promise.resolve(
        options.onPaired?.({
          keyId: key.keyId,
          privateKey: key.privateKey,
          publicKey: key.publicKey,
          pairedAt: Date.now(),
        }),
      ).catch(() => undefined);
    } finally {
      frames.stop();
    }
  };
};
