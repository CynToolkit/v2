import { describe, expect, it } from "vitest";
import { extractPairingToken, getPairingStage } from "./hosted-pairing";

const token = "0123456789abcdef".repeat(4);

describe("extractPairingToken", () => {
  it("accepts a bare token with surrounding whitespace", () => {
    expect(extractPairingToken(` ${token}\n`)).toBe(token);
  });

  it("finds the token in a pasted terminal line", () => {
    expect(extractPairingToken(`$ ${token} (expires)`)).toBe(token);
  });

  it("rejects partial, uppercase or longer values", () => {
    expect(extractPairingToken(token.slice(1))).toBe("");
    expect(extractPairingToken(token.toUpperCase())).toBe("");
    expect(extractPairingToken(`${token}0`)).toBe("");
    expect(extractPairingToken("")).toBe("");
  });
});

describe("getPairingStage", () => {
  it("walks the pairing flow", () => {
    expect(getPairingStage("offline", false, false)).toBe("idle");
    expect(getPairingStage("connecting", true, false)).toBe("connecting");
    expect(getPairingStage("starting", true, false)).toBe("starting");
    expect(getPairingStage("offline", true, false)).toBe("failed");
  });

  it("reports a dropped connection after a successful pairing", () => {
    expect(getPairingStage("offline", false, true)).toBe("lost");
  });
});
