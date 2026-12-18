import { mkdtempSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { agentPairingTtlMinutes } from "@pipelab/constants";
import type { AgentPublicKey } from "@pipelab/shared";
import { PairedEditorError, PairedEditorStore } from "./paired-editors";

const key = (seed: string): AgentPublicKey => ({
  kty: "EC",
  crv: "P-256",
  x: seed.repeat(43).slice(0, 43),
  y: seed.repeat(43).slice(0, 43),
});

const input = (keyId: string) => ({
  keyId,
  name: "Chrome on Linux",
  origin: "https://editor.example",
  publicKey: key("a"),
  code: "123 456",
  from: "203.0.113.4",
});

describe("paired editor store", () => {
  let directory: string;
  let time: number;
  let store: PairedEditorStore;

  beforeEach(() => {
    directory = mkdtempSync(join(tmpdir(), "pipelab-paired-"));
    time = 1_000_000;
    store = new PairedEditorStore(directory, () => time);
  });
  afterEach(() => rmSync(directory, { recursive: true, force: true }));

  test("starts empty", () => {
    expect(store.list()).toEqual([]);
  });

  // Windows has no POSIX modes: the file inherits the user's profile permissions there.
  test.skipIf(process.platform === "win32")("keeps the file private once written", () => {
    store.addRequest(input("key-one"));
    expect(statSync(store.file).mode & 0o777).toBe(0o600);
  });

  test("approving a request trusts that key and clears the request", () => {
    const request = store.addRequest(input("key-one"))!;
    expect(store.outcome(request)).toBe("pending");
    const editor = store.approve(request.id);
    expect(editor).toMatchObject({ id: "key-one", origin: "https://editor.example" });
    expect(store.requests()).toEqual([]);
    expect(store.outcome(request)).toBe("approved");
    expect(store.find("key-one", "https://editor.example")?.id).toBe("key-one");
  });

  test("trust is tied to the origin the key was approved for", () => {
    store.approve(store.addRequest(input("key-one"))!.id);
    expect(store.find("key-one", "https://elsewhere.example")).toBeUndefined();
  });

  test("a declined or expired request reports why", () => {
    const declined = store.addRequest(input("key-one"))!;
    store.deny(declined.id);
    expect(store.outcome(declined)).toBe("rejected");

    const expiring = store.addRequest(input("key-two"))!;
    time += agentPairingTtlMinutes * 60_000;
    expect(store.outcome(expiring)).toBe("expired");
    expect(store.requests()).toEqual([]);
  });

  test("a new request from the same key replaces the old one", () => {
    store.addRequest(input("key-one"));
    store.addRequest(input("key-one"));
    expect(store.requests()).toHaveLength(1);
  });

  test("limits how many requests can wait", () => {
    for (const id of ["a", "b", "c", "d", "e"]) expect(store.addRequest(input(id))).toBeDefined();
    expect(store.addRequest(input("f"))).toBeUndefined();
  });

  test("revoking removes trust and an id prefix is enough", () => {
    store.approve(store.addRequest(input("abcdef"))!.id);
    store.revoke("abc");
    expect(store.find("abcdef", "https://editor.example")).toBeUndefined();
    expect(() => store.revoke("abc")).toThrow(PairedEditorError);
  });

  test("an ambiguous prefix is refused instead of guessing", () => {
    store.approve(store.addRequest(input("abc1"))!.id);
    store.approve(store.addRequest(input("abc2"))!.id);
    expect(() => store.revoke("abc")).toThrow(/several/);
  });

  test("a damaged file fails closed instead of being overwritten", () => {
    writeFileSync(store.file, "{not json");
    expect(() => store.list()).toThrow(PairedEditorError);
  });
});
