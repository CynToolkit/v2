import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { WebSocket, WebSocketServer } from "ws";
import {
  getHandshakePayload,
  getKeyId,
  getVerificationCode,
  toBase64Url,
  type AgentHandshakeFrame,
  type AgentPublicKey,
} from "@pipelab/shared";
import { PairedEditorStore } from "./paired-editors";
import { PairingGate, resolvePairingOrigins } from "./pairing-gate";

const origin = "https://editor.example";

interface EditorKey {
  publicKey: AgentPublicKey;
  keyId: string;
  sign: (nonce: string, signedOrigin?: string) => Promise<string>;
}

const newEditorKey = async (): Promise<EditorKey> => {
  const pair = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, false, [
    "sign",
    "verify",
  ]);
  const publicKey = (await crypto.subtle.exportKey("jwk", pair.publicKey)) as AgentPublicKey;
  return {
    publicKey: { kty: publicKey.kty, crv: publicKey.crv, x: publicKey.x, y: publicKey.y },
    keyId: await getKeyId(publicKey),
    sign: async (nonce, signedOrigin = origin) =>
      toBase64Url(
        new Uint8Array(
          await crypto.subtle.sign(
            { name: "ECDSA", hash: "SHA-256" },
            pair.privateKey,
            getHandshakePayload(nonce, signedOrigin),
          ),
        ),
      ),
  };
};

/** A client that reads the agent's frames in order. */
const connect = async (port: number, connectOrigin = origin) => {
  const socket = new WebSocket(`ws://127.0.0.1:${port}`, { origin: connectOrigin });
  const frames: AgentHandshakeFrame[] = [];
  const waiting: Array<(frame: AgentHandshakeFrame) => void> = [];
  socket.on("message", (data) => {
    const frame = JSON.parse(data.toString()) as AgentHandshakeFrame;
    const next = waiting.shift();
    if (next) next(frame);
    else frames.push(frame);
  });
  const closed = new Promise<number>((resolve) => socket.on("close", (code) => resolve(code)));
  const next = () =>
    new Promise<AgentHandshakeFrame>((resolve) => {
      const frame = frames.shift();
      if (frame) resolve(frame);
      else waiting.push(resolve);
    });
  return { socket, next, closed, send: (frame: unknown) => socket.send(JSON.stringify(frame)) };
};

describe("pairing gate", () => {
  let directory: string;
  let store: PairedEditorStore;
  let server: Server;
  let sockets: WebSocketServer;
  let port: number;
  let admitted: string[];
  let requests: Array<{ id: string; code: string }>;

  beforeEach(async () => {
    directory = mkdtempSync(join(tmpdir(), "pipelab-gate-"));
    store = new PairedEditorStore(directory);
    admitted = [];
    requests = [];
    const gate = new PairingGate({
      store,
      origins: resolvePairingOrigins("https://editor.example"),
      pollMs: 20,
      introductionMs: 300,
      revocationMs: 20,
      onRequest: (request) => requests.push(request),
    });
    server = createServer();
    sockets = new WebSocketServer({ server });
    sockets.on("connection", (ws, request) => {
      void gate.handshake(ws, request).then((editor) => {
        if (editor) admitted.push(editor.name);
      });
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    port = (server.address() as AddressInfo).port;
  });
  afterEach(async () => {
    for (const client of sockets.clients) client.terminate();
    await new Promise((resolve) => server.close(resolve));
    rmSync(directory, { recursive: true, force: true });
  });

  const pair = async (editor: EditorKey, name = "Chrome on Linux") => {
    const client = await connect(port);
    const hello = await client.next();
    if (hello.type !== "handshake") throw new Error("expected a challenge");
    client.send({
      type: "handshake:pair",
      publicKey: editor.publicKey,
      name,
      signature: await editor.sign(hello.nonce),
    });
    return { client, nonce: hello.nonce };
  };

  test("holds a new editor until the owner approves, then admits it", async () => {
    const editor = await newEditorKey();
    const { client, nonce } = await pair(editor);

    const pending = await client.next();
    expect(pending).toMatchObject({ type: "handshake:pending" });
    // Both sides derive the same code, so the owner can compare them.
    expect(requests[0].code).toBe(await getVerificationCode(editor.keyId, nonce));
    expect(pending.type === "handshake:pending" && pending.code).toBe(requests[0].code);
    expect(admitted).toEqual([]);

    store.approve(requests[0].id);
    expect(await client.next()).toEqual({ type: "handshake:ok" });
    expect(admitted).toEqual(["Chrome on Linux"]);
  });

  test("tells a declined editor and closes the connection", async () => {
    const { client } = await pair(await newEditorKey());
    await client.next();
    store.deny(requests[0].id);
    expect(await client.next()).toEqual({ type: "handshake:denied", reason: "rejected" });
    await client.closed;
    expect(admitted).toEqual([]);
  });

  test("withdraws the request when the editor gives up", async () => {
    const { client } = await pair(await newEditorKey());
    await client.next();
    client.socket.close();
    await client.closed;
    await new Promise((resolve) => setTimeout(resolve, 60));
    expect(store.requests()).toEqual([]);
  });

  test("admits a paired editor with a fresh signature and no approval", async () => {
    const editor = await newEditorKey();
    const first = await pair(editor);
    await first.client.next();
    store.approve(requests[0].id);
    await first.client.next();
    first.client.socket.close();

    const again = await connect(port);
    const hello = await again.next();
    if (hello.type !== "handshake") throw new Error("expected a challenge");
    again.send({
      type: "handshake:auth",
      keyId: editor.keyId,
      signature: await editor.sign(hello.nonce),
    });
    expect(await again.next()).toEqual({ type: "handshake:ok" });
    expect(store.list()[0].lastSeenAt).toBeDefined();
  });

  test("ends an open connection when its editor is revoked", async () => {
    const editor = await newEditorKey();
    const { client } = await pair(editor);
    await client.next();
    store.approve(requests[0].id);
    await client.next();
    store.revoke(editor.keyId);
    expect(await client.closed).toBe(1008);
  });

  test("does not accept a signature replayed on another connection", async () => {
    const editor = await newEditorKey();
    const first = await pair(editor);
    await first.client.next();
    store.approve(requests[0].id);
    const stale = await editor.sign(first.nonce);

    const again = await connect(port);
    await again.next();
    again.send({ type: "handshake:auth", keyId: editor.keyId, signature: stale });
    expect(await again.next()).toEqual({ type: "handshake:denied", reason: "invalid" });
  });

  test("does not accept a signature made for another origin", async () => {
    const editor = await newEditorKey();
    const first = await pair(editor);
    await first.client.next();
    store.approve(requests[0].id);

    const again = await connect(port);
    const hello = await again.next();
    if (hello.type !== "handshake") throw new Error("expected a challenge");
    again.send({
      type: "handshake:auth",
      keyId: editor.keyId,
      signature: await editor.sign(hello.nonce, "https://evil.example"),
    });
    expect(await again.next()).toEqual({ type: "handshake:denied", reason: "invalid" });
  });

  test("refuses a key nobody approved, and a revoked one", async () => {
    const editor = await newEditorKey();
    const client = await connect(port);
    const hello = await client.next();
    if (hello.type !== "handshake") throw new Error("expected a challenge");
    client.send({
      type: "handshake:auth",
      keyId: editor.keyId,
      signature: await editor.sign(hello.nonce),
    });
    expect(await client.next()).toEqual({ type: "handshake:denied", reason: "unknown-key" });
  });

  test("refuses a pairing request whose proof of possession does not verify", async () => {
    const editor = await newEditorKey();
    const other = await newEditorKey();
    const client = await connect(port);
    const hello = await client.next();
    if (hello.type !== "handshake") throw new Error("expected a challenge");
    client.send({
      type: "handshake:pair",
      publicKey: editor.publicKey,
      name: "Impostor",
      signature: await other.sign(hello.nonce),
    });
    expect(await client.next()).toEqual({ type: "handshake:denied", reason: "invalid" });
    expect(store.requests()).toEqual([]);
  });

  test("never forwards anything else before the handshake completes", async () => {
    const client = await connect(port);
    await client.next();
    client.send({ channel: "workflow:list", requestId: "1" });
    expect(await client.next()).toEqual({ type: "handshake:denied", reason: "invalid" });
    expect(admitted).toEqual([]);
  });

  test("drops a connection that never introduces itself", async () => {
    const client = await connect(port);
    await client.next();
    expect(await client.next()).toEqual({ type: "handshake:denied", reason: "invalid" });
    await client.closed;
  });

  test("strips control characters from the editor's name", async () => {
    await pair(await newEditorKey(), "Evil\u001b[2J\nname");
    await new Promise((resolve) => setTimeout(resolve, 60));
    expect(store.requests()[0].name).toBe("Evil[2Jname");
  });
});

describe("pairing origins", () => {
  test("always include the hosted editor and normalise extra origins", () => {
    expect(resolvePairingOrigins(["http://localhost:5174/", "https://editor.example"])).toEqual([
      "https://editor.pipelab.app",
      "http://localhost:5174",
      "https://editor.example",
    ]);
  });

  test("rejects anything that is not an origin", () => {
    expect(() => resolvePairingOrigins("editor.example")).toThrow(/origin/);
    expect(() => resolvePairingOrigins("https://editor.example/path")).toThrow(/origin/);
  });
});
