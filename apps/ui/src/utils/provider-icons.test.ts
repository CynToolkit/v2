import { describe, expect, it } from "vitest";
import { coreTaskIcon, providerIconClass } from "./provider-icons";

describe("coreTaskIcon", () => {
  it.each([
    ["@pipelab/core/preflight", "mdi mdi-clipboard-check-outline"],
    ["@pipelab/core/fs/copy", "mdi mdi-content-copy"],
    ["@pipelab/core/archive/unzip", "mdi mdi-folder-zip-outline"],
    ["@pipelab/core/release/before-build", "mdi mdi-console-line"],
    ["@pipelab/core/release/hook", "mdi mdi-console-line"],
  ])("gives %s an icon", (uses, expected) => {
    expect(providerIconClass(coreTaskIcon(uses))).toBe(expected);
  });

  it("never leaves a step without one", () => {
    expect(providerIconClass(coreTaskIcon(undefined))).toBe("mdi mdi-cog-outline");
    expect(providerIconClass(coreTaskIcon("@pipelab/plugin-x/unknown"))).toBe(
      "mdi mdi-cog-outline",
    );
  });
});
