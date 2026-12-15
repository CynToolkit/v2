import { mkdir, mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { WorkflowArtifactInstance } from "@pipelab/workflow-runtime";
import { measureArtifacts } from "./measure-artifacts";

const artifact = (path: string, extra: Partial<WorkflowArtifactInstance> = {}) =>
  ({
    id: "a",
    descriptor: { kind: "files", container: "file" },
    path,
    stepId: "step",
    artifact: "output",
    ...extra,
  }) satisfies WorkflowArtifactInstance;

describe("measureArtifacts", () => {
  let root: string;
  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), "pipelab-measure-"));
  });
  afterEach(async () => {
    await rm(root, { recursive: true, force: true });
  });

  it("gives a file its size and SHA-256", async () => {
    const file = join(root, "game.zip");
    await writeFile(file, "abc");
    const [measured] = await measureArtifacts([artifact(file)]);
    expect(measured).toMatchObject({
      size: 3,
      checksum: "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
    });
  });

  it("sums a folder's files, counts a link as itself and gives no checksum", async () => {
    const folder = join(root, "build");
    await mkdir(join(folder, "sub"), { recursive: true });
    await writeFile(join(folder, "a.txt"), "12345");
    await writeFile(join(folder, "sub", "b.txt"), "123");
    await symlink(join(folder, "a.txt"), join(folder, "link"));
    const [measured] = await measureArtifacts([artifact(folder)]);
    expect(measured?.size).toBeGreaterThanOrEqual(8);
    expect(measured?.size).toBeLessThan(8 + 4096);
    expect(measured?.checksum).toBeUndefined();
  });

  it("keeps a size already known and leaves a missing path alone", async () => {
    const known = artifact(join(root, "known"), { size: 42 });
    const missing = artifact(join(root, "gone"));
    expect(await measureArtifacts([known, missing])).toEqual([known, missing]);
  });
});
