/**
 * How an editor and an agent trust each other. One flow serves every setup (local agent, remote
 * agent, hosted or self-hosted editor): the editor asks to pair, the owner approves the request on
 * the agent, and every later connection proves possession of the approved key.
 *
 * The editor keeps a non-extractable P-256 key; the agent stores only its public half. A
 * connection starts with a nonce from the agent that the editor signs together with its origin, so
 * nothing replayable ever crosses the wire.
 */

/** The public half of an editor key: an uncompressed P-256 point. */
export interface AgentPublicKey {
  kty: "EC";
  crv: "P-256";
  x: string;
  y: string;
}

/** Frames of the pairing handshake. They never carry a `channel`, so they are not API requests. */
export type AgentHandshakeFrame =
  | { type: "handshake"; nonce: string }
  | { type: "handshake:auth"; keyId: string; signature: string }
  | { type: "handshake:pair"; publicKey: AgentPublicKey; name: string; signature: string }
  | { type: "handshake:pending"; requestId: string; code: string; expiresAt: number }
  | { type: "handshake:ok" }
  | { type: "handshake:denied"; reason: AgentDeniedReason };

/**
 * - `unknown-key`: the agent does not know this editor (never paired, or revoked).
 * - `rejected`: the owner declined the request.
 * - `expired`: nobody approved in time.
 * - `rate-limited`: too many attempts or pending requests.
 * - `invalid`: the proof did not verify or the request is malformed.
 */
export type AgentDeniedReason = "unknown-key" | "rejected" | "expired" | "rate-limited" | "invalid";

export const agentHandshakeFrameTypes = [
  "handshake",
  "handshake:auth",
  "handshake:pair",
  "handshake:pending",
  "handshake:ok",
  "handshake:denied",
] as const;

export const isAgentHandshakeFrame = (value: unknown): value is AgentHandshakeFrame =>
  typeof value === "object" &&
  value !== null &&
  "type" in value &&
  typeof value.type === "string" &&
  (agentHandshakeFrameTypes as readonly string[]).includes(value.type);

const textEncoder = new TextEncoder();

export const toBase64Url = (bytes: Uint8Array): string =>
  btoa(String.fromCharCode(...bytes))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/, "");

export const fromBase64Url = (value: string): Uint8Array<ArrayBuffer> => {
  const padded = value.replaceAll("-", "+").replaceAll("_", "/");
  const binary = atob(padded + "=".repeat((4 - (padded.length % 4)) % 4));
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
};

/** What an editor signs to prove it holds its key for this connection and this origin. */
export const getHandshakePayload = (nonce: string, origin: string): Uint8Array<ArrayBuffer> =>
  textEncoder.encode(`pipelab-agent-v1\n${nonce}\n${origin}`);

/** The RFC 7638 thumbprint of a public key: a stable, collision-resistant id for it. */
export const getKeyId = async (key: AgentPublicKey): Promise<string> => {
  const canonical = JSON.stringify({ crv: key.crv, kty: key.kty, x: key.x, y: key.y });
  const digest = await globalThis.crypto.subtle.digest("SHA-256", textEncoder.encode(canonical));
  return toBase64Url(new Uint8Array(digest));
};

/**
 * Six digits both sides compute from the key and the connection nonce. The owner compares what
 * the editor and the agent show: a key swapped in between produces a different code.
 */
export const getVerificationCode = async (keyId: string, nonce: string): Promise<string> => {
  const digest = await globalThis.crypto.subtle.digest(
    "SHA-256",
    textEncoder.encode(`pipelab-pairing-code-v1\n${keyId}\n${nonce}`),
  );
  const value = new DataView(digest).getUint32(0) % 1_000_000;
  const digits = String(value).padStart(6, "0");
  return `${digits.slice(0, 3)} ${digits.slice(3)}`;
};

/** A key pair shape check shared by both sides: only a well-formed P-256 point is accepted. */
export const isAgentPublicKey = (value: unknown): value is AgentPublicKey =>
  typeof value === "object" &&
  value !== null &&
  "kty" in value &&
  "crv" in value &&
  "x" in value &&
  "y" in value &&
  value.kty === "EC" &&
  value.crv === "P-256" &&
  typeof value.x === "string" &&
  typeof value.y === "string" &&
  /^[A-Za-z0-9_-]{43}$/.test(value.x) &&
  /^[A-Za-z0-9_-]{43}$/.test(value.y);
