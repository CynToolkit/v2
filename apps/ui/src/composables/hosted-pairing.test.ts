import { describe, expect, it } from "vitest";
import { getPairingStage } from "./hosted-pairing";

const stage = (overrides: Partial<Parameters<typeof getPairingStage>[0]> = {}) =>
  getPairingStage({
    status: "offline",
    attempted: false,
    wasReady: false,
    awaitingApproval: false,
    ...overrides,
  });

describe("getPairingStage", () => {
  it("is idle until an attempt is made", () => {
    expect(stage()).toBe("idle");
  });

  it("waits for approval while the agent holds the request", () => {
    expect(stage({ status: "connecting" })).toBe("connecting");
    expect(stage({ status: "connecting", awaitingApproval: true })).toBe("awaiting-approval");
  });

  it("treats a connected, not yet ready agent as starting", () => {
    expect(stage({ status: "starting" })).toBe("starting");
    expect(stage({ status: "ready" })).toBe("starting");
  });

  it("reports a failed attempt, and a lost connection after a successful one", () => {
    expect(stage({ attempted: true })).toBe("failed");
    expect(stage({ wasReady: true })).toBe("lost");
  });
});
