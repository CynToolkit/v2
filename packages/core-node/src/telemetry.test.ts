import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { isTelemetryEnabledFor, readTelemetryChoice, settingsFileFor } from "./telemetry";

describe("saved telemetry choice", () => {
  let userData: string;
  beforeEach(() => {
    userData = mkdtempSync(join(tmpdir(), "pipelab-telemetry-"));
    mkdirSync(join(userData, "config"));
  });
  afterEach(() => rmSync(userData, { recursive: true, force: true }));

  const save = (content: string) => writeFileSync(settingsFileFor(userData), content);

  it("is not asked yet without a settings file", () => {
    expect(readTelemetryChoice(userData)).toBeUndefined();
    expect(isTelemetryEnabledFor(userData, {})).toBe(false);
  });

  it("reads the choice fresh on every call", () => {
    save(JSON.stringify({ telemetry: "granted" }));
    expect(isTelemetryEnabledFor(userData, {})).toBe(true);

    save(JSON.stringify({ telemetry: "denied" }));
    expect(isTelemetryEnabledFor(userData, {})).toBe(false);
  });

  it("treats corrupt or unknown values as not asked", () => {
    save("{ nope");
    expect(readTelemetryChoice(userData)).toBeUndefined();
    save(JSON.stringify({ telemetry: "maybe" }));
    expect(readTelemetryChoice(userData)).toBeUndefined();
  });

  it("lets DO_NOT_TRACK win over a granted choice", () => {
    save(JSON.stringify({ telemetry: "granted" }));
    expect(isTelemetryEnabledFor(userData, { DO_NOT_TRACK: "1" })).toBe(false);
  });
});
