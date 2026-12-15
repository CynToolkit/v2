import { mkdtemp, mkdir, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  CORE_WORKFLOW_TASKS,
  createLocalHost,
  type WorkflowTaskContext,
} from "@pipelab/workflow-runtime";
import { zipFolder } from "../utils/fs-extras";
import { createCoreFilesystemWorkflowTasks } from "./filesystem";

const roots: string[] = [];

afterEach(async () => {
  await Promise.all(roots.splice(0).map((root) => rm(root, { recursive: true, force: true })));
});

/** A ZIP that holds one self-contained folder per architecture, like a Construct desktop export. */
const archiveWithArchitectureFolders = async () => {
  const root = await mkdtemp(join(tmpdir(), "pipelab-unzip-task-"));
  roots.push(root);
  const source = join(root, "source");
  for (const architecture of ["x64", "arm64"]) {
    await mkdir(join(source, architecture), { recursive: true });
    await writeFile(join(source, architecture, "game.exe"), architecture);
  }
  await writeFile(join(source, "WindowsIconUpdater.exe"), "tool");
  const archive = join(root, "export.zip");
  await zipFolder(source, archive, vi.fn());
  return { root, archive };
};

const unzipWith = async (inputs: Record<string, unknown>, root: string) => {
  const host = createLocalHost(join(root, "workspace"));
  const setArtifact = vi.fn();
  const context: WorkflowTaskContext = {
    step: {
      id: "extract",
      uses: CORE_WORKFLOW_TASKS.unzip,
      artifacts: { output: { descriptor: { kind: "files", container: "directory" } } },
    },
    inputs: { ...inputs, to: join(root, "extracted") },
    connectionValues: {},
    outputs: {},
    artifacts: [],
    services: undefined,
    workspace: host.workspace,
    filesystem: host.filesystem,
    processes: host.processes,
    logger: host.logger,
    signal: new AbortController().signal,
    log: vi.fn(),
    logStream: vi.fn(),
    reportProgress: vi.fn(),
    setArtifact,
    withPhases: () => ({ phase: async () => undefined }),
  };
  const task = createCoreFilesystemWorkflowTasks()[CORE_WORKFLOW_TASKS.unzip];
  return { result: await task(context), setArtifact };
};

describe("unzip task", () => {
  it("publishes the whole extraction without a subdirectory", async () => {
    const { root, archive } = await archiveWithArchitectureFolders();
    const { result, setArtifact } = await unzipWith({ file: archive }, root);
    expect(result).toEqual({ output: join(root, "extracted"), path: join(root, "extracted") });
    expect(setArtifact).toHaveBeenCalledWith("output", join(root, "extracted"));
  });

  it("publishes only the selected subdirectory", async () => {
    const { root, archive } = await archiveWithArchitectureFolders();
    const { result, setArtifact } = await unzipWith({ file: archive, subdirectory: "x64" }, root);
    const selected = join(root, "extracted", "x64");
    expect(result).toEqual({ output: selected, path: selected });
    expect(setArtifact).toHaveBeenCalledWith("output", selected);
    await expect(stat(join(selected, "game.exe"))).resolves.toBeDefined();
  });

  it("fails when the archive has no such folder", async () => {
    const { root, archive } = await archiveWithArchitectureFolders();
    await expect(unzipWith({ file: archive, subdirectory: "arm" }, root)).rejects.toThrow(
      'The archive has no "arm" folder',
    );
  });

  it("rejects a subdirectory that leaves the extracted archive", async () => {
    const { root, archive } = await archiveWithArchitectureFolders();
    await expect(unzipWith({ file: archive, subdirectory: "../source" }, root)).rejects.toThrow(
      "must stay inside the archive",
    );
  });
});
