import { mkdtemp, mkdir, readFile, readlink, rm, symlink, writeFile } from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { checkDirectoryCleanup, copyPath, removePath } from "./filesystem";

describe("workflow filesystem primitives", () => {
  let workspace: string | undefined;

  afterEach(async () => {
    if (workspace) await rm(workspace, { recursive: true, force: true });
    workspace = undefined;
  });

  it("copies directories, records a cleanup marker, and removes them safely", async () => {
    workspace = await mkdtemp(join(tmpdir(), "pipelab-workflow-fs-"));
    const source = join(workspace, "source");
    const output = join(workspace, "output");
    await mkdir(source);
    await writeFile(join(source, "index.html"), "hello");

    const copied = await copyPath({ from: source, to: output, cleanup: true });

    expect(copied.output).toBe(output);
    expect(await readFile(join(output, "index.html"), "utf8")).toBe("hello");
    await expect(readFile(join(output, ".pipelab", "metadata.json"), "utf8")).resolves.toContain(
      '"createdBy": "fs:copy"',
    );

    await removePath(output);
    await expect(readFile(join(output, "index.html"), "utf8")).rejects.toThrow();
  });

  it.skipIf(process.platform === "win32")(
    "copies a relative symlink as it is, so a macOS framework still works once copied",
    async () => {
      workspace = await mkdtemp(join(tmpdir(), "pipelab-workflow-fs-"));
      const source = join(workspace, "source");
      const framework = join(source, "Squirrel.framework");
      await mkdir(join(framework, "Versions", "A", "Resources"), { recursive: true });
      await symlink("A", join(framework, "Versions", "Current"));
      await symlink("Versions/Current/Resources", join(framework, "Resources"));

      await copyPath({ from: source, to: join(workspace, "copy") });

      const copied = join(workspace, "copy", "Squirrel.framework");
      expect(await readlink(join(copied, "Resources"))).toBe("Versions/Current/Resources");
      expect(await readlink(join(copied, "Versions", "Current"))).toBe("A");
    },
  );

  it("refuses to clean a non-empty directory without a Pipelab marker", async () => {
    workspace = await mkdtemp(join(tmpdir(), "pipelab-workflow-fs-"));
    const source = join(workspace, "source");
    const output = join(workspace, "output");
    await mkdir(source);
    await writeFile(join(source, "new.txt"), "new");
    await mkdir(output);
    await writeFile(join(output, "keep.txt"), "keep");

    await expect(copyPath({ from: source, to: output, cleanup: true })).rejects.toThrow(
      /not created by Pipelab/,
    );
    await expect(readFile(join(output, "keep.txt"), "utf8")).resolves.toBe("keep");
  });

  it("tells beforehand whether a directory may be cleared", async () => {
    workspace = await mkdtemp(join(tmpdir(), "pipelab-workflow-fs-"));
    const missing = join(workspace, "missing");
    const empty = join(workspace, "empty");
    const foreign = join(workspace, "foreign");
    const owned = join(workspace, "owned");
    await Promise.all(
      [empty, foreign, join(owned, ".pipelab")].map((dir) => mkdir(dir, { recursive: true })),
    );
    await writeFile(join(foreign, "notes.txt"), "mine");
    await writeFile(join(owned, "index.html"), "built");

    expect(await checkDirectoryCleanup(missing)).toBe("safe");
    expect(await checkDirectoryCleanup(empty)).toBe("safe");
    expect(await checkDirectoryCleanup(owned)).toBe("safe");
    expect(await checkDirectoryCleanup(foreign)).toBe("not-pipelab");
    expect(await checkDirectoryCleanup(homedir())).toBe("protected");
  });
});
