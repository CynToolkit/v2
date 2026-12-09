import { describe, expect, it, vi } from "vitest";
import { createReleaseConfig, type ReleaseConfig } from "@pipelab/shared";
import { buildCoreReleaseRegistry } from "./registry";
import { noDestinationIssue, planReleaseForEditor, planReleaseForHost } from "./plan-for-host";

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

describe("planReleaseForEditor", () => {
  it("returns build inputs and provider options with the plan and skips unresolved paths", async () => {
    const inspect = vi.fn(async () => ({
      issues: [],
      fieldOptions: { preset: [{ label: "Linux", value: "Linux" }] },
      fieldValues: { "targets.web.config.preset": "Linux" },
    }));
    const registry = buildCoreReleaseRegistry();
    const construct = registry.producers.find(
      (item) => item.id === "@pipelab/plugin-construct/producer",
    )!;
    const editorRegistry = {
      ...registry,
      producers: registry.producers.map((item) =>
        item === construct ? { ...item, inspect } : item,
      ),
    };
    const config: ReleaseConfig = {
      ...baseConfig(),
      source: { provider: "@pipelab/plugin-construct/source", config: { path: "/tmp/game.c3p" } },
      builds: [
        {
          id: "web",
          type: "web",
          engine: construct.id,
          config: {},
          targets: [{ id: "web", config: {} }],
        },
        {
          id: "desktop",
          type: "desktop",
          engine: "@pipelab/plugin-electron/producer",
          config: {},
          targets: [{ id: "linux-x64", config: {} }],
        },
      ],
    };

    const plan = await planReleaseForEditor(config, editorRegistry, { host });
    expect(plan.buildInputChoices).toEqual({
      web: [{ source: true }],
      desktop: [{ buildId: "web", targetId: "web" }],
    });
    expect(plan.buildInspections).toEqual({
      web: { issues: [], fieldOptions: { preset: [{ label: "Linux", value: "Linux" }] } },
    });
    expect(
      planReleaseForHost(config, editorRegistry, { host }).plan.buildInspections,
    ).toBeUndefined();
    config.source.config.path = "${{ env.CONSTRUCT_PROJECT }}";
    expect((await planReleaseForEditor(config, editorRegistry, { host })).buildInspections).toEqual(
      {},
    );
    expect(inspect).toHaveBeenCalledOnce();
  });
});
