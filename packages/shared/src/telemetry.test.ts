import { describe, expect, it } from "vitest";
import { isTelemetryAllowed } from "./telemetry";

describe("isTelemetryAllowed", () => {
  it("is off until the user grants it", () => {
    expect(isTelemetryAllowed(undefined, {})).toBe(false);
    expect(isTelemetryAllowed("denied", {})).toBe(false);
    expect(isTelemetryAllowed("granted", {})).toBe(true);
  });

  it("lets DO_NOT_TRACK and PIPELAB_TELEMETRY=0 override a granted choice", () => {
    expect(isTelemetryAllowed("granted", { DO_NOT_TRACK: "1" })).toBe(false);
    expect(isTelemetryAllowed("granted", { PIPELAB_TELEMETRY: "0" })).toBe(false);
    expect(isTelemetryAllowed("granted", { PIPELAB_TELEMETRY: "off" })).toBe(false);
    expect(isTelemetryAllowed("granted", { DO_NOT_TRACK: "0" })).toBe(true);
  });

  it("lets headless hosts opt in with PIPELAB_TELEMETRY=1", () => {
    expect(isTelemetryAllowed(undefined, { PIPELAB_TELEMETRY: "1" })).toBe(true);
    expect(isTelemetryAllowed("denied", { PIPELAB_TELEMETRY: "1" })).toBe(true);
    expect(isTelemetryAllowed(undefined, { PIPELAB_TELEMETRY: "1", DO_NOT_TRACK: "1" })).toBe(
      false,
    );
  });
});
