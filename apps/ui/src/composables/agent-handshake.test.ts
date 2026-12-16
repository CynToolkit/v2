import { describe, expect, it, vi } from "vitest";
import {
  fromBase64Url,
  getHandshakePayload,
  getKeyId,
  getVerificationCode,
  type AgentHandshakeFrame,
  type AgentPublicKey,
} from "@pipelab/shared";
import { AgentHandshakeError, createAgentHandshake } from "./agent-handshake";

const origin = "https://editor.example";

/** The agent's side of the socket: records what the editor sends and feeds it frames. */
const fakeSocket = () => {
  const listeners = new Map<string, Set<(event: unknown) => void>>();
  const sent: Array<Record<string, unknown>> = [];
  const socket = {
    send: (data: string) => sent.push(JSON.parse(data)),
    addEventListener: (type: string, listener: (event: unknown) => void) => {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type)!.add(listener);
    },
    removeEventListener: (type: string, listener: (event: unknown) => void) =>
      listeners.get(type)?.delete(listener),
  };
  const emit = (type: string, event: unknown) =>
    listeners.get(type)?.forEach((listener) => listener(event));
  return {
    socket: socket as unknown as WebSocket,
    sent,
    receive: (frame: AgentHandshakeFrame) => emit("message", { data: JSON.stringify(frame) }),
    close: () => emit("close", {}),
    listenerCount: () => [...listeners.values()].reduce((total, set) => total + set.size, 0),
  };
};

const verifies = async (key: AgentPublicKey, nonce: string, signature: string) =>
  crypto.subtle.verify(
    { name: "ECDSA", hash: "SHA-256" },
    await crypto.subtle.importKey("jwk", key, { name: "ECDSA", namedCurve: "P-256" }, false, [
      "verify",
    ]),
    fromBase64Url(signature),
    getHandshakePayload(nonce, origin),
  );

/** Key generation and signing are asynchronous: wait for the editor to have answered. */
const answered = (agent: { sent: unknown[] }, count = 1) =>
  vi.waitFor(() => expect(agent.sent.length).toBeGreaterThanOrEqual(count));

describe("agent handshake", () => {
  it("asks to pair with a proof of possession and shows the code it computes itself", async () => {
    const agent = fakeSocket();
    const onPending = vi.fn();
    const onPaired = vi.fn();
    const handshake = createAgentHandshake({
      origin,
      name: "Chrome on Linux",
      onPending,
      onPaired,
    });
    const done = handshake(agent.socket);

    agent.receive({ type: "handshake", nonce: "nonce-1" });
    await answered(agent);
    const [request] = agent.sent;
    expect(request).toMatchObject({ type: "handshake:pair", name: "Chrome on Linux" });
    const publicKey = request.publicKey as AgentPublicKey;
    expect(await verifies(publicKey, "nonce-1", request.signature as string)).toBe(true);

    // The agent sends a different code: the editor still shows what it derived from its own key.
    agent.receive({ type: "handshake:pending", requestId: "r1", code: "000 000", expiresAt: 0 });
    await vi.waitFor(() => expect(onPending).toHaveBeenCalled());
    expect(onPending).toHaveBeenCalledWith(
      await getVerificationCode(await getKeyId(publicKey), "nonce-1"),
    );

    agent.receive({ type: "handshake:ok" });
    await done;
    expect(onPaired).toHaveBeenCalledWith(
      expect.objectContaining({ keyId: await getKeyId(publicKey), publicKey }),
    );
    expect(agent.listenerCount()).toBe(0);
  });

  it("admits the connection without waiting for the key to be saved", async () => {
    const agent = fakeSocket();
    const onPaired = vi.fn(() => new Promise<void>(() => undefined));
    const done = createAgentHandshake({ origin, name: "x", onPaired })(agent.socket);
    agent.receive({ type: "handshake", nonce: "n" });
    await answered(agent);
    agent.receive({ type: "handshake:ok" });
    // The agent sends its state right away: the connection must already be open for it.
    await expect(done).resolves.toBeUndefined();
    expect(onPaired).toHaveBeenCalledOnce();
  });

  it("keeps a private key that cannot be exported", async () => {
    const agent = fakeSocket();
    const onPaired = vi.fn();
    const done = createAgentHandshake({ origin, name: "x", onPaired })(agent.socket);
    agent.receive({ type: "handshake", nonce: "n" });
    await answered(agent);
    agent.receive({ type: "handshake:ok" });
    await done;
    const { privateKey } = onPaired.mock.calls[0][0];
    expect(privateKey.extractable).toBe(false);
    await expect(crypto.subtle.exportKey("jwk", privateKey)).rejects.toThrow();
  });

  it("proves the stored key instead of asking again, and again after a reconnect", async () => {
    const first = fakeSocket();
    const onPaired = vi.fn();
    const handshake = createAgentHandshake({ origin, name: "x", onPaired });
    const pairing = handshake(first.socket);
    first.receive({ type: "handshake", nonce: "n1" });
    await answered(first);
    first.receive({ type: "handshake:ok" });
    await pairing;

    const again = fakeSocket();
    const reconnecting = handshake(again.socket);
    again.receive({ type: "handshake", nonce: "n2" });
    await answered(again);
    const [auth] = again.sent;
    expect(auth).toMatchObject({ type: "handshake:auth", keyId: onPaired.mock.calls[0][0].keyId });
    expect(
      await verifies(onPaired.mock.calls[0][0].publicKey, "n2", auth.signature as string),
    ).toBe(true);
    again.receive({ type: "handshake:ok" });
    await reconnecting;
    expect(onPaired).toHaveBeenCalledTimes(1);
  });

  it("reports a refusal and does not retry it on its own", async () => {
    const agent = fakeSocket();
    const onDenied = vi.fn();
    const done = createAgentHandshake({ origin, name: "x", onDenied })(agent.socket);
    agent.receive({ type: "handshake", nonce: "n" });
    await answered(agent);
    agent.receive({ type: "handshake:pending", requestId: "r", code: "1", expiresAt: 0 });
    agent.receive({ type: "handshake:denied", reason: "rejected" });
    await expect(done).rejects.toBeInstanceOf(AgentHandshakeError);
    expect(onDenied).toHaveBeenCalledWith("rejected");
  });

  it("fails when the agent closes the connection mid-handshake", async () => {
    const agent = fakeSocket();
    const done = createAgentHandshake({ origin, name: "x" })(agent.socket);
    agent.close();
    await expect(done).rejects.toThrow(/closed/);
  });
});
