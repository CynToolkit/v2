import { describe, expect, it } from "vitest";
import {
  defaultHostedEditorOrigin,
  getLocalPairingCommand,
  getLocalPairingUrl,
  isLocalPairingUrl,
  toOrigin,
  websocketPort,
} from "@pipelab/constants";

describe("local pairing address", () => {
  it("follows the port it is given", () => {
    expect(getLocalPairingUrl()).toBe(`ws://127.0.0.1:${websocketPort}/hosted-pairing`);
    expect(getLocalPairingUrl(40123)).toBe("ws://127.0.0.1:40123/hosted-pairing");
  });

  it("recognises only the loopback pairing endpoint, whatever the port", () => {
    expect(isLocalPairingUrl(getLocalPairingUrl(40123))).toBe(true);
    expect(isLocalPairingUrl("ws://localhost:33753/hosted-pairing")).toBe(false);
    expect(isLocalPairingUrl("wss://127.0.0.1:33753/hosted-pairing")).toBe(false);
    expect(isLocalPairingUrl("ws://127.0.0.1:33753/")).toBe(false);
    expect(isLocalPairingUrl("not a url")).toBe(false);
  });
});

describe("getLocalPairingCommand", () => {
  it("is the bare command for the default deployment", () => {
    expect(getLocalPairingCommand()).toBe("pipelab serve --pair-hosted-editor");
    expect(getLocalPairingCommand({ origin: defaultHostedEditorOrigin })).toBe(
      "pipelab serve --pair-hosted-editor",
    );
  });

  it("adds whatever differs from the defaults", () => {
    expect(getLocalPairingCommand({ port: 40123, origin: "http://localhost:5174" })).toBe(
      "pipelab serve --pair-hosted-editor --port 40123 --hosted-editor-origin http://localhost:5174",
    );
  });
});

describe("toOrigin", () => {
  it("accepts an origin with or without a trailing slash", () => {
    expect(toOrigin("http://localhost:5174")).toBe("http://localhost:5174");
    expect(toOrigin("https://editor.example/")).toBe("https://editor.example");
  });

  it("rejects anything that is not just an origin", () => {
    for (const value of ["https://editor.example/app", "ftp://x.example", "editor.example", ""])
      expect(toOrigin(value)).toBeUndefined();
  });
});
