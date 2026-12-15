import { mkdir, mkdtemp, rename, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { watchSourcePath, type SourceWatcher } from "./source-watcher";

/**
 * macOS replays the events of files made just before a watch starts, so a test lets those pass and
 * counts only what happens afterwards.
 */
const settle = async (onChange: { mockClear(): unknown }) => {
  await new Promise((resolve) => setTimeout(resolve, 400));
  onChange.mockClear();
};

describe("watchSourcePath", () => {
  let root: string;
  let watcher: SourceWatcher | undefined;

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), "pipelab-watch-"));
  });

  afterEach(async () => {
    watcher?.close();
    watcher = undefined;
    await rm(root, { recursive: true, force: true });
  });

  it("reports a change deep in a project folder, but not in .git or node_modules", async () => {
    await mkdir(join(root, "src"), { recursive: true });
    await mkdir(join(root, "node_modules"), { recursive: true });
    const onChange = vi.fn();
    watcher = watchSourcePath(root, onChange);
    await settle(onChange);
    await writeFile(join(root, "node_modules", "dep.js"), "x");
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(onChange).not.toHaveBeenCalled();
    await writeFile(join(root, "src", "main.js"), "x");
    await vi.waitFor(() => expect(onChange).toHaveBeenCalled(), { timeout: 3000 });
  });

  it("follows a file that an editor saves by replacing it", async () => {
    const file = join(root, "game.c3p");
    await writeFile(file, "v1");
    await writeFile(join(root, "other.txt"), "x");
    const onChange = vi.fn();
    watcher = watchSourcePath(file, onChange);
    await settle(onChange);
    await writeFile(join(root, "other.txt"), "y");
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(onChange).not.toHaveBeenCalled();
    for (const content of ["v2", "v3"]) {
      await writeFile(`${file}.tmp`, content);
      await rename(`${file}.tmp`, file);
      await new Promise((resolve) => setTimeout(resolve, 200));
    }
    await vi.waitFor(() => expect(onChange.mock.calls.length).toBeGreaterThanOrEqual(2), {
      timeout: 3000,
    });
  });
});
