import { describe, expect, it } from "vitest";
import { createReleaseConfig, type ReleaseConfig } from "@pipelab/shared";
import { buildCoreReleaseRegistry } from "./registry";
import { noDestinationIssue, planReleaseForHost } from "./plan-for-host";

const host = { platform: process.platform, architecture: process.arch };

const baseConfig = (): ReleaseConfig =>
  createReleaseConfig({
    id: "no-destination",
    project: "project",
    name: "No destination",
    source: { provider: "@pipelab/core/source/folder", config: { path: "/tmp/game" } },
  });

const folderDestination = (enabled: boolean): ReleaseConfig["destinations"][number] => ({
  id: "folder",
  provider: "@pipelab/core/destination/folder",
  enabled,
  config: {},
  slots: [
    { id: "slot", enabled: true, input: { source: true }, config: { outputDir: "/tmp/out" } },
  ],
});

const blockers = (config: ReleaseConfig) =>
  planReleaseForHost(config, buildCoreReleaseRegistry(), { host }).plan.issues.filter(
    (issue) => issue.code === noDestinationIssue.code,
  );

describe("planReleaseForHost", () => {
  it("blocks shipping a workflow without destinations", () => {
    expect(blockers(baseConfig())).toEqual([noDestinationIssue]);
  });

  it("blocks shipping when every destination is disabled", () => {
    expect(blockers({ ...baseConfig(), destinations: [folderDestination(false)] })).toEqual([
      noDestinationIssue,
    ]);
  });

  it("does not report it once an enabled destination exists", () => {
    expect(blockers({ ...baseConfig(), destinations: [folderDestination(true)] })).toEqual([]);
  });
});
