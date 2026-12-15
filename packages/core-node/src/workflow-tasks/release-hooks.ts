import {
  chmod,
  cp,
  lstat,
  mkdir,
  mkdtemp,
  readlink,
  readdir,
  realpath,
  rm,
  stat,
  writeFile,
} from "node:fs/promises";
import { basename, delimiter, dirname, isAbsolute, join, relative, sep } from "node:path";
import {
  RELEASE_BEFORE_BUILD_TASK_ID,
  RELEASE_HOOK_COMMAND_PHASE,
  type ReleaseHookStage,
} from "@pipelab/shared";
import type { WorkflowTask, WorkflowTaskContext } from "@pipelab/workflow-runtime";
import type { ProviderServices } from "../workflow-tasks";

const requiredString = (value: unknown, field: string): string => {
  if (typeof value !== "string" || !value.trim()) {
    throw new Error(`The release hook ${field} must be a non-empty string.`);
  }
  return value;
};

const isInside = (root: string, target: string): boolean => {
  const pathFromRoot = relative(root, target);
  return (
    pathFromRoot === "" ||
    (pathFromRoot !== ".." && !pathFromRoot.startsWith(`..${sep}`) && !isAbsolute(pathFromRoot))
  );
};

const assertNoExternalSymlinks = async (root: string): Promise<void> => {
  const pending = [root];
  while (pending.length) {
    const directory = pending.pop();
    if (!directory) continue;
    for (const entry of await readdir(directory, { withFileTypes: true })) {
      const entryPath = join(directory, entry.name);
      if (entry.isSymbolicLink()) {
        const linkTarget = await readlink(entryPath);
        const resolvedTarget = await realpath(entryPath).catch(() => {
          throw new Error(`The release hook input contains a broken symlink: ${entryPath}`);
        });
        if (!isInside(root, resolvedTarget)) {
          throw new Error(
            `The release hook input contains a symlink outside its staged copy: ${entryPath}`,
          );
        }
        if (isAbsolute(linkTarget)) {
          throw new Error(`The release hook input contains an absolute symlink: ${entryPath}`);
        }
      } else if (entry.isDirectory()) pending.push(entryPath);
    }
  }
};

const shellQuote = (value: string): string => `'${value.replaceAll("'", `'"'"'`)}'`;

const createPnpmShim = async (
  workspaceRoot: string,
  nodeExecutable: string,
  pnpmExecutable: string,
): Promise<string> => {
  const shimDirectory = await mkdtemp(join(workspaceRoot, "pipelab-before-build-bin-"));
  if (process.platform === "win32") {
    const batchEscape = (value: string) => value.replaceAll("%", "%%");
    await writeFile(
      join(shimDirectory, "pnpm.cmd"),
      `@echo off\r\n"${batchEscape(nodeExecutable)}" "${batchEscape(pnpmExecutable)}" %*\r\nexit /b %errorlevel%\r\n`,
    );
  } else {
    const shim = join(shimDirectory, "pnpm");
    await writeFile(
      shim,
      `#!/bin/sh\nexec ${shellQuote(nodeExecutable)} ${shellQuote(pnpmExecutable)} "$@"\n`,
    );
    await chmod(shim, 0o755);
  }
  return shimDirectory;
};

const environmentVariableName = (name: string): string =>
  Object.keys(process.env).find((key) => key.toUpperCase() === name) || name;

const ensureNotAborted = (signal: AbortSignal): void => {
  if (signal.aborted) {
    const error = new Error(String(signal.reason || "Workflow cancelled"));
    error.name = "AbortError";
    throw error;
  }
};

export const releaseBeforeBuildWorkflowTask: WorkflowTask<ProviderServices> = async (context) => {
  const inputArtifact = requiredString(context.inputs.input, "input artifact");
  const command = requiredString(context.inputs.command, "command");
  const profileId = requiredString(context.inputs.profileId, "build profile ID");
  const artifactRoot = await realpath(inputArtifact).catch(() => {
    throw new Error(`The release hook input artifact does not exist: ${inputArtifact}`);
  });
  const artifactStats = await stat(artifactRoot);
  if (!artifactStats.isDirectory()) {
    throw new Error(
      `The release hook input is not a directory and cannot be staged safely: ${artifactRoot}`,
    );
  }
  await assertNoExternalSymlinks(artifactRoot);
  ensureNotAborted(context.signal);

  const result = await runHookCommand(context, command, "beforeBuild", artifactRoot, {
    PIPELAB_BUILD_PROFILE_ID: profileId,
    PIPELAB_ARTIFACT_PATH: artifactRoot,
    PIPELAB_ARTIFACT_DIR: artifactRoot,
  });
  if (context.step.artifacts?.output) context.setArtifact("output", artifactRoot);
  return { ...result, output: artifactRoot };
};

const runHookCommand = async (
  context: WorkflowTaskContext<ProviderServices>,
  command: string,
  stage: ReleaseHookStage,
  cwd: string,
  hookEnvironment: Record<string, string>,
) => {
  const { run, executables } = context.services;
  const runtime = {
    PIPELAB_RUN_ID: requiredString(run.id, "run ID"),
    PIPELAB_WORKFLOW_ID: requiredString(run.workflowId, "workflow ID"),
    PIPELAB_PROJECT_ID: requiredString(run.projectId, "project ID"),
    PIPELAB_HOOK_STAGE: stage,
    ...hookEnvironment,
    PIPELAB_RELEASE_VERSION: requiredString(run.releaseVersion, "release version"),
  };
  const shimDirectory = await createPnpmShim(
    context.workspace.root,
    requiredString(executables.node, "managed Node executable"),
    requiredString(executables.pnpm, "managed pnpm executable"),
  );
  const pathName = environmentVariableName("PATH");
  const inheritedPath = process.env[pathName] || "";
  const env: Record<string, string | undefined> = {};

  for (const key of Object.keys(process.env)) {
    if (key.toUpperCase().startsWith("PIPELAB_")) {
      env[key] = undefined;
    }
  }
  Object.assign(env, runtime, {
    [pathName]: [shimDirectory, dirname(executables.node), inheritedPath]
      .filter(Boolean)
      .join(delimiter),
  });
  if (process.platform === "win32") {
    const pathextName = environmentVariableName("PATHEXT");
    const extensions = (process.env[pathextName] || ".COM;.EXE;.BAT;.CMD")
      .split(";")
      .filter(Boolean);
    if (!extensions.some((extension) => extension.toUpperCase() === ".CMD"))
      extensions.push(".CMD");
    env[pathextName] = extensions.join(";");
  }

  context.log(`Running ${stage} command in ${cwd}.`);
  try {
    const result = await context.processes.execute(command, [], {
      cwd,
      env,
      shell: true,
      signal: context.signal,
      onStdout: (chunk) => context.logStream("stdout", chunk),
      onStderr: (chunk) => context.logStream("stderr", chunk),
    });
    ensureNotAborted(context.signal);
    if (result.exitCode !== 0) {
      throw new Error(`${stage} command exited with code ${result.exitCode ?? -1}.`);
    }
    return { exitCode: result.exitCode, duration: result.duration };
  } finally {
    await rm(shimDirectory, { recursive: true, force: true });
  }
};

export { RELEASE_BEFORE_BUILD_TASK_ID };

export const releaseHookWorkflowTask: WorkflowTask<ProviderServices> = async (context) => {
  const { inputs, signal } = context;
  const command = requiredString(inputs.command, "command");
  const stage = inputs.stage;
  if (stage === "afterDeploy") {
    const destinationId = requiredString(inputs.destinationId, "destination ID");
    await context
      .withPhases([RELEASE_HOOK_COMMAND_PHASE])
      .phase(RELEASE_HOOK_COMMAND_PHASE.id, async ({ warn }) => {
        try {
          await runHookCommand(context, command, stage, context.workspace.root, {
            PIPELAB_DESTINATION_ID: destinationId,
          });
        } catch (error) {
          ensureNotAborted(signal);
          warn(error instanceof Error ? error.message : String(error));
        }
      });
    return;
  }
  if (stage !== "afterBuild" && stage !== "beforeDeploy") {
    throw new Error("Unknown release hook stage.");
  }
  const input = requiredString(inputs.input, "input artifact");
  const source = await realpath(input);
  const stats = await stat(source);
  const directory = stats.isDirectory();
  if (!directory && !stats.isFile())
    throw new Error("Hook input must be a local file or directory.");
  if (directory) await assertNoExternalSymlinks(source);
  ensureNotAborted(signal);
  // Stage in the run's staging folder, never inside the workspace: the input can be the workspace
  // root itself (a decompressed export), and a directory cannot be copied into itself. The folder
  // belongs to the run, so it stays with the artifact and is removed with the run.
  const staging =
    inputs.copy === true ? requiredString(inputs.staging, "staging folder") : undefined;
  if (staging) await mkdir(staging, { recursive: true });
  const artifact = staging ? join(staging, basename(input)) : source;
  const cwd = directory ? artifact : dirname(artifact);
  try {
    if (staging) await cp(source, artifact, { recursive: directory, verbatimSymlinks: true });
    ensureNotAborted(signal);
    const scope: Record<string, string> =
      stage === "afterBuild"
        ? {
            PIPELAB_BUILD_PROFILE_ID: requiredString(inputs.profileId, "build profile ID"),
            PIPELAB_BUILD_TARGET_ID: requiredString(inputs.targetId, "build target ID"),
          }
        : {
            PIPELAB_DESTINATION_ID: requiredString(inputs.destinationId, "destination ID"),
            PIPELAB_DEPLOYMENT_SLOT_ID: requiredString(inputs.slotId, "slot ID"),
          };
    const result = await runHookCommand(context, command, stage, cwd, {
      ...scope,
      PIPELAB_ARTIFACT_PATH: artifact,
      PIPELAB_ARTIFACT_DIR: cwd,
    });
    const output = await lstat(artifact);
    if (directory ? !output.isDirectory() : !output.isFile()) {
      throw new Error("A hook must leave its artifact at the original path and container type.");
    }
    if (directory) await assertNoExternalSymlinks(artifact);
    context.setArtifact("output", artifact);
    return { ...result, output: artifact };
  } catch (error) {
    if (staging) await rm(staging, { recursive: true, force: true }).catch((): void => undefined);
    throw error;
  }
};
