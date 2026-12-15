import { describe, expect, it } from "vitest";
import { runStepLabel } from "./run-step-label";

const packageStep = (id: string) => ({ id, uses: "@pipelab/plugin-electron/package" });

describe("runStepLabel", () => {
  it("names the target of a packaging step", () => {
    expect(runStepLabel(packageStep("package-windows"))).toBe("Package with Electron · Windows");
  });

  it("tells architectures of the same target apart", () => {
    expect(runStepLabel(packageStep("package-macos-arm64"))).toBe(
      "Package with Electron · macOS arm64",
    );
    expect(runStepLabel(packageStep("package-macos-x64"))).toBe(
      "Package with Electron · macOS x64",
    );
  });

  it("falls back to the step name, then its id, without a task", () => {
    expect(runStepLabel({ id: "x", name: "Named" })).toBe("Named");
    expect(runStepLabel({ id: "x" })).toBe("x");
  });
});
