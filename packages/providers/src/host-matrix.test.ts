import { describe, expect, it } from "vitest";
import electron from "./electron";
import type { ProviderReleaseDefinition } from "@pipelab/shared";

const hosts = { win32: "win32", linux: "linux", darwin: "darwin" } as const;
const availability = (
  provider: { release?: ProviderReleaseDefinition },
  targetId: string,
  platform: string,
) =>
  provider.release?.producers
    ?.flatMap((producer) => producer.targets)
    .find((target) => target.id === targetId)
    ?.isAvailable?.({ platform, architecture: "x64" })?.available;

describe("host build matrix", () => {
  it("builds every Electron target, macOS included, on any host", () => {
    const electronTargets = electron.release?.producers
      ?.flatMap((producer) => producer.targets)
      .map((target) => target.id);
    expect(electronTargets).toEqual(expect.arrayContaining(["macos-arm64", "macos-x64"]));
    for (const host of Object.values(hosts))
      for (const target of electronTargets ?? [])
        // No host rule at all: an unsigned macOS package does not need a Mac.
        expect(availability(electron, target, host)).toBeUndefined();
  });
});
