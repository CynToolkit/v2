import { access, mkdtemp, mkdir, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  RELEASE_BEFORE_BUILD_TASK_ID,
  RELEASE_HOOK_TASK_ID,
  RELEASE_HOOK_VARIABLES,
} from "@pipelab/shared";
import { createLocalHost, type WorkflowTaskContext } from "@pipelab/workflow-runtime";
import { PipelabContext } from "../context";
import type { ProviderServices } from "../workflow-tasks";
import { releaseBeforeBuildWorkflowTask, releaseHookWorkflowTask } from "./release-hooks";

const roots: string[] = [];

const sandbox = async () => {
  const root = await mkdtemp(join(tmpdir(), "pipelab-before-build-task-"));
  roots.push(root);
  return root;
};

afterEach(async () => {
  await Promise.all(roots.splice(0).map((root) => rm(root, { recursive: true, force: true })));
});

describe("release beforeBuild task", () => {
  it.skipIf(process.platform === "win32")(
    "rejects an external data.json symlink before running a command",
    async () => {
      const root = await sandbox();
      const workspaceRoot = join(root, "workspace");
      const artifactRoot = join(root, "artifact");
      const outsideData = join(root, "outside-data.json");
      await mkdir(workspaceRoot, { recursive: true });
      await mkdir(artifactRoot, { recursive: true });
      await writeFile(outsideData, '{"untouched":true}');
      await symlink(outsideData, join(artifactRoot, "data.json"));

      const host = createLocalHost(workspaceRoot);
      const services: ProviderServices = {
        context: new PipelabContext({ userDataPath: join(root, "user-data") }),
        executables: { node: process.execPath, pnpm: join(root, "pnpm.cjs") },
        run: {
          id: "run-id",
          workflowId: "workflow-id",
          projectId: "project-id",
          releaseVersion: "1.0.0",
        },
        workflowCachePath: workspaceRoot,
      };
      const taskContext: WorkflowTaskContext<ProviderServices> = {
        step: { id: "before-build", uses: RELEASE_BEFORE_BUILD_TASK_ID },
        inputs: {
          input: artifactRoot,
          command: "should-not-run",
          profileId: "profile-id",
        },
        connectionValues: {},
        outputs: {},
        artifacts: [],
        services,
        workspace: host.workspace,
        filesystem: host.filesystem,
        processes: host.processes,
        logger: host.logger,
        signal: new AbortController().signal,
        log: vi.fn(),
        logStream: vi.fn(),
        reportProgress: vi.fn(),
        setArtifact: vi.fn(),
        withPhases: () => ({ phase: async () => undefined }),
      };

      await expect(releaseBeforeBuildWorkflowTask(taskContext)).rejects.toThrow(
        "symlink outside its staged copy",
      );
      await expect(readFile(outsideData, "utf8")).resolves.toBe('{"untouched":true}');
    },
  );
});

describe("release beforeDeploy hook", () => {
  // Runs a beforeDeploy hook whose input is the workspace root, as for a decompressed export.
  const runHook = async (command: string) => {
    const root = await sandbox();
    const workspaceRoot = join(root, "workspace");
    await mkdir(workspaceRoot, { recursive: true });
    await writeFile(join(workspaceRoot, "index.html"), "<html></html>");

    const host = createLocalHost(workspaceRoot);
    const services: ProviderServices = {
      context: new PipelabContext({ userDataPath: join(root, "user-data") }),
      executables: { node: process.execPath, pnpm: join(root, "pnpm.cjs") },
      run: {
        id: "run-id",
        workflowId: "workflow-id",
        projectId: "project-id",
        releaseVersion: "1.0.0",
      },
      workflowCachePath: workspaceRoot,
    };
    const taskContext: WorkflowTaskContext<ProviderServices> = {
      step: { id: "before-deploy", uses: RELEASE_HOOK_TASK_ID },
      inputs: {
        stage: "beforeDeploy",
        input: workspaceRoot,
        copy: true,
        staging: join(root, "run-staging", "before-deploy"),
        command,
        destinationId: "destination-id",
        slotId: "slot-id",
      },
      connectionValues: {},
      outputs: {},
      artifacts: [],
      services,
      workspace: host.workspace,
      filesystem: host.filesystem,
      processes: host.processes,
      logger: host.logger,
      signal: new AbortController().signal,
      log: vi.fn(),
      logStream: vi.fn(),
      reportProgress: vi.fn(),
      setArtifact: vi.fn(),
      withPhases: () => ({ phase: async () => undefined }),
    };
    const result = await releaseHookWorkflowTask(taskContext);
    return { workspaceRoot, staged: (result as { output: string }).output };
  };

  it.skipIf(process.platform === "win32")(
    "stages a copy outside the workspace when the input is the workspace root",
    async () => {
      const { workspaceRoot, staged } = await runHook("echo hooked > marker.txt");

      expect(staged.startsWith(workspaceRoot)).toBe(false);
      // The copy lives in the run's own staging folder, not in a temporary one.
      expect(staged).toContain(join("run-staging", "before-deploy"));
      await expect(readFile(join(staged, "marker.txt"), "utf8")).resolves.toBe("hooked\n");
      await expect(readFile(join(staged, "index.html"), "utf8")).resolves.toBe("<html></html>");
      await expect(access(join(workspaceRoot, "marker.txt"))).rejects.toThrow();
    },
  );

  it.skipIf(process.platform === "win32")(
    "passes exactly the variables the editor lists for the stage",
    async () => {
      const { staged } = await runHook("env | grep '^PIPELAB_' | cut -d= -f1 | sort > vars.txt");

      const received = (await readFile(join(staged, "vars.txt"), "utf8")).trim().split("\n");
      const listed = RELEASE_HOOK_VARIABLES.filter((variable) =>
        variable.stages.includes("beforeDeploy"),
      )
        .map((variable) => variable.name)
        .sort();
      expect(received).toEqual(listed);
    },
  );
});
