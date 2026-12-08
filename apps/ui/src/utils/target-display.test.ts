import { describe, expect, it } from "vitest";
import { targetDisplayLabel, targetIconClass } from "./target-display";

describe("target display", () => {
  it("builds a readable label from the declared output", () => {
    expect(
      targetDisplayLabel({
        id: "linux-x64",
        label: "linux-x64",
        output: { platform: "linux", architecture: "x64" },
      }),
    ).toBe("Linux (x64)");
    expect(
      targetDisplayLabel({
        id: "macos-arm64",
        label: "macos-arm64",
        output: { platform: "macos", architecture: "arm64" },
      }),
    ).toBe("macOS (Apple Silicon)");
  });

  it("falls back to the id and handles web or unknown targets", () => {
    expect(targetDisplayLabel({ id: "windows-arm64", label: "windows-arm64" })).toBe(
      "Windows (ARM64)",
    );
    expect(targetDisplayLabel({ id: "web", label: "web" })).toBe("Web");
    expect(targetDisplayLabel({ id: "custom", label: "Custom" })).toBe("Custom");
    expect(targetIconClass({ id: "web", label: "web" })).toBe("mdi mdi-web");
    expect(targetIconClass({ id: "custom", label: "Custom" })).toBeUndefined();
  });
});
