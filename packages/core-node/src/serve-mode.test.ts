import { describe, expect, it } from "vitest";
import { resolvePairingOrigin } from "./serve-mode";

describe("resolvePairingOrigin", () => {
  it("is not pairing unless asked", () => {
    expect(resolvePairingOrigin({})).toBeUndefined();
    expect(resolvePairingOrigin({ mode: "standalone", allowedOrigin: "https://x.example" })).toBe(
      undefined,
    );
  });

  it("allows the hosted editor by default and --allowed-origin for another one", () => {
    expect(resolvePairingOrigin({ mode: "pairing" })).toBe("https://editor.pipelab.app");
    expect(resolvePairingOrigin({ mode: "pairing", allowedOrigin: "http://localhost:5174/" })).toBe(
      "http://localhost:5174",
    );
  });

  it("refuses anything that would widen who can reach the agent", () => {
    for (const widening of [{ host: "0.0.0.0" }, { authToken: "secret" }, { desktopHosted: true }])
      expect(() => resolvePairingOrigin({ mode: "pairing", ...widening })).toThrow(
        /cannot be combined/,
      );
  });

  it("refuses an origin that is not an origin", () => {
    expect(() =>
      resolvePairingOrigin({ mode: "pairing", allowedOrigin: "https://x.example/app" }),
    ).toThrow(/must be an origin/);
  });
});
