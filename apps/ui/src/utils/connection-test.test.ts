import { describe, expect, it } from "vitest";
import {
  addConnectionTestProgress,
  connectionTestButtonLabel,
  connectionTestFingerprint,
  connectionTestMessage,
  connectionTestProgressDetails,
  connectionTestSummary,
  currentConnectionTest,
  decideConnectionSave,
  type ConnectionTestProgressState,
} from "./connection-test";

const fp = connectionTestFingerprint("@pipelab/plugin-itch", { apiKey: "a" });

describe("decideConnectionSave", () => {
  it("tests first when the current values were not tested", () => {
    expect(decideConnectionSave({ testable: true, fingerprint: fp })).toEqual({ action: "test" });
  });

  it("blocks a failed test with its message", () => {
    expect(
      decideConnectionSave({
        testable: true,
        fingerprint: fp,
        tested: { fingerprint: fp, result: { status: "failed", message: "rejected" } },
      }),
    ).toEqual({ action: "block", message: "rejected" });
  });

  it("saves after verified and unverifiable results", () => {
    for (const result of [
      { status: "verified" },
      { status: "unverifiable", reason: "offline" },
    ] as const) {
      expect(
        decideConnectionSave({
          testable: true,
          fingerprint: fp,
          tested: { fingerprint: fp, result },
        }),
      ).toEqual({ action: "save" });
    }
  });

  it("invalidates a result when a field changes", () => {
    const edited = connectionTestFingerprint("@pipelab/plugin-itch", { apiKey: "b" });
    const tested = { fingerprint: fp, result: { status: "verified" } } as const;
    expect(decideConnectionSave({ testable: true, fingerprint: edited, tested })).toEqual({
      action: "test",
    });
    expect(currentConnectionTest(edited, tested)).toBeUndefined();
    expect(currentConnectionTest(fp, tested)).toEqual({ status: "verified" });
  });

  it("saves untestable types directly", () => {
    expect(decideConnectionSave({ testable: false, fingerprint: fp })).toEqual({ action: "save" });
  });
});

describe("connectionTestMessage", () => {
  it("describes each outcome", () => {
    expect(connectionTestMessage({ status: "verified" })).toBe("Connection verified");
    expect(connectionTestMessage({ status: "failed", message: "no" })).toBe("no");
    expect(connectionTestMessage({ status: "unverifiable", reason: "offline" })).toBe("offline");
  });
});

describe("connectionTestSummary", () => {
  it("lists what a verified test confirmed, or the reason otherwise", () => {
    expect(
      connectionTestSummary({ status: "verified", details: ["Signed in as pipelab", "Checked"] }),
    ).toBe("Signed in as pipelab\nChecked");
    expect(connectionTestSummary({ status: "verified" })).toBe("");
    expect(connectionTestSummary({ status: "failed", message: "no" })).toBe("no");
  });
});

describe("connection test progress", () => {
  it("keeps one line per action and the latest percent", () => {
    let state = addConnectionTestProgress(undefined, { message: "Downloading", percent: 10 });
    state = addConnectionTestProgress(state, { message: "Downloading", percent: 55.4 });
    state = addConnectionTestProgress(state, { message: "Installing" });
    expect(state.percent).toBeUndefined();
    expect(connectionTestProgressDetails(state)).toBe("Downloading (55%)\nInstalling");
    expect(connectionTestButtonLabel("Test", state)).toBe("Test");
    state = addConnectionTestProgress(state, { message: "Installing", percent: 99.6 });
    expect(connectionTestButtonLabel("Test", state)).toBe("Test 100%");
  });

  it("keeps only the latest lines", () => {
    let state: ConnectionTestProgressState | undefined;
    for (let step = 0; step < 12; step++) {
      state = addConnectionTestProgress(state, { message: `Step ${step}` });
    }
    expect(state?.lines).toHaveLength(8);
    expect(state?.lines.at(-1)?.message).toBe("Step 11");
  });
});
