import { describe, expect, it } from "vitest";
import plugin from "../../index";

describe("Electron Release registry", () => {
  it("keeps the producer and task without legacy node metadata", () => {
    expect("nodes" in plugin).toBe(false);
    expect(plugin.release?.producers?.map((producer) => producer.id)).toContain(
      "@pipelab/plugin-electron/producer",
    );
    expect(Object.keys(plugin.workflowTasks ?? {})).toEqual([
      "@pipelab/plugin-electron/electron:package:v2",
      "@pipelab/plugin-electron/electron:prebuilt:v1",
    ]);
  });

  it("registers the prebuilt producer hidden and buildable on any host", () => {
    const prebuilt = plugin.release?.producers?.find(
      (producer) => producer.id === "@pipelab/plugin-electron/prebuilt",
    );
    expect(prebuilt?.hidden).toBe(true);
    expect(prebuilt?.targets.map((target) => target.id)).toEqual(
      plugin.release?.producers
        ?.find((producer) => producer.id === "@pipelab/plugin-electron/producer")
        ?.targets.map((target) => target.id),
    );
    expect(prebuilt?.targets.every((target) => target.isAvailable === undefined)).toBe(true);
  });
});
