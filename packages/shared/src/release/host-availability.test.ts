import { describe, expect, it } from "vitest";
import { withoutHostUnavailableBuilds } from "./host-availability";
import type { ReleaseConfig, ReleaseRegistry } from "./types";
import { partialDouble } from "../test-doubles";

const registry = partialDouble<ReleaseRegistry>({
  producers: [
    { id: "bundle", inputs: "many", targets: [{ id: "folder" }] },
    {
      id: "engine",
      targets: [
        { id: "linux-x64" },
        {
          id: "macos-arm64",
          isAvailable: (host: { platform: string }) =>
            host.platform === "darwin" ? { available: true } : { available: false, reason: "no" },
        },
      ],
    },
  ],
});

const config = partialDouble<ReleaseConfig>({
  builds: [
    {
      id: "b",
      engine: "engine",
      targets: [
        { id: "linux-x64", config: {} },
        { id: "macos-arm64", config: {} },
      ],
    },
  ],
  destinations: [
    {
      id: "d",
      slots: [
        { id: "s1", enabled: true, input: { buildId: "b", targetId: "linux-x64" }, config: {} },
        { id: "s2", enabled: true, input: { buildId: "b", targetId: "macos-arm64" }, config: {} },
      ],
    },
  ],
});

describe("withoutHostUnavailableBuilds", () => {
  it("drops unavailable targets and the deployments that take them", () => {
    const result = withoutHostUnavailableBuilds(config, registry, {
      platform: "linux",
      architecture: "x64",
    });
    expect(result.builds[0]?.targets.map((target) => target.id)).toEqual(["linux-x64"]);
    expect(result.destinations[0]?.slots.map((slot) => slot.enabled)).toEqual([true, false]);
  });

  it("leaves out a bundle that has an input this host cannot build, and its deployments", () => {
    const withBundle = partialDouble<ReleaseConfig>({
      builds: [
        ...config.builds,
        {
          id: "mac",
          engine: "bundle",
          targets: [{ id: "folder", config: {} }],
          inputs: [{ buildId: "b", targetId: "macos-arm64" }],
        },
        {
          id: "all",
          engine: "bundle",
          targets: [{ id: "folder", config: {} }],
          inputs: [{ buildId: "mac", targetId: "folder" }],
        },
        {
          id: "linux",
          engine: "bundle",
          targets: [{ id: "folder", config: {} }],
          inputs: [{ buildId: "b", targetId: "linux-x64" }],
        },
      ],
      destinations: [
        {
          id: "d",
          slots: [
            { id: "m", enabled: true, input: { buildId: "mac", targetId: "folder" }, config: {} },
            { id: "a", enabled: true, input: { buildId: "all", targetId: "folder" }, config: {} },
            { id: "l", enabled: true, input: { buildId: "linux", targetId: "folder" }, config: {} },
          ],
        },
      ],
    });
    const result = withoutHostUnavailableBuilds(withBundle, registry, {
      platform: "linux",
      architecture: "x64",
    });
    expect(result.builds.map((build) => build.id)).toEqual(["b", "linux"]);
    expect(result.destinations[0]?.slots.map((slot) => slot.enabled)).toEqual([false, false, true]);
  });

  it("leaves a config alone when every target is available", () => {
    expect(
      withoutHostUnavailableBuilds(config, registry, { platform: "darwin", architecture: "arm64" }),
    ).toBe(config);
  });
});
