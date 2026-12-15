import { describe, expect, it } from "vitest";
import { artifactDisplayName } from "./artifact-display";

describe("artifactDisplayName", () => {
  it("names an artifact by platform and format, falling back to its kind", () => {
    expect(
      artifactDisplayName({
        descriptor: { kind: "application", platform: "linux", container: "archive", format: "zip" },
      }),
    ).toBe("linux · zip");
    expect(artifactDisplayName({ descriptor: { kind: "project", container: "file" } })).toBe(
      "project",
    );
  });
});
