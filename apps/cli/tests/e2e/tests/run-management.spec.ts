import { spawn } from "node:child_process";
import { mkdir, mkdtemp, open, readFile, unlink, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { once } from "node:events";
import { afterEach, describe, expect, test } from "vitest";
import { PipelabContext } from "@pipelab/core-node";
import { createReleaseConfig, type ReleaseConfig } from "@pipelab/shared";
import { createSandbox } from "@pipelab/test-utils";

const root = fileURLToPath(new URL("../../..", import.meta.url));

describe("CLI run management", () => {
  let sandbox: Awaited<ReturnType<typeof createSandbox>> | undefined;
  let activeRun: string | undefined;

  const cli = async (...args: string[]) => {
    const directory = await mkdtemp(join(sandbox!.path, "command-"));
    const stdoutPath = join(directory, "stdout");
    const stderrPath = join(directory, "stderr");
    const stdoutFile = await open(stdoutPath, "w");
    const stderrFile = await open(stderrPath, "w");
    try {
      const child = spawn(
        process.execPath,
        ["--import", "tsx", "src/index.ts", ...args, "--user-data", sandbox!.paths.userData],
        {
          cwd: root,
          stdio: ["ignore", stdoutFile.fd, stderrFile.fd],
          env: { ...process.env, TEST: "true", SUPABASE_URL: "", SUPABASE_PUBLISHABLE_KEY: "" },
        },
      );
      const timer = setTimeout(() => child.kill("SIGKILL"), 45_000);
      try {
        const [code] = await once(child, "exit");
        const [stdout, stderr] = await Promise.all([
          readFile(stdoutPath, "utf8"),
          readFile(stderrPath, "utf8"),
        ]);
        if (code !== 0)
          throw Object.assign(new Error(`CLI failed: ${args.join(" ")}\n${stdout}${stderr}`), {
            code,
            stdout,
            stderr,
          });
        return { stdout, stderr };
      } finally {
        clearTimeout(timer);
      }
    } finally {
      await Promise.all([stdoutFile.close(), stderrFile.close()]);
    }
  };

  afterEach(async () => {
    if (activeRun) {
      await cli("run", "cancel", activeRun).catch(() => undefined);
      await cli("run", "watch", activeRun, "--timeout", "15").catch(() => undefined);
    }
    activeRun = undefined;
    await sandbox?.remove();
    sandbox = undefined;
  });

  async function fixture(slow = false) {
    sandbox = await createSandbox("cli-runs");
    const context = new PipelabContext({ userDataPath: sandbox.paths.userData });
    for (const path of [context.getNodePath(), context.getPnpmBinPath()]) {
      await mkdir(dirname(path), { recursive: true });
      await writeFile(path, "fixture runtime");
    }
    const sourcePath = sandbox.paths.input;
    await mkdir(sourcePath, { recursive: true });
    await writeFile(join(sourcePath, "index.html"), "<h1>Fixture</h1>");
    const target = slow
      ? `${{ win32: "windows", darwin: "macos" }[process.platform] ?? "linux"}-${process.arch}`
      : "zip";
    const config: ReleaseConfig = {
      ...createReleaseConfig({
        id: "run-fixture",
        project: "run-project",
        name: "Run fixture",
        source: {
          provider: slow ? "@pipelab/core/source/web-folder" : "@pipelab/core/source/folder",
          config: { path: sourcePath },
        },
      }),
      builds: [
        {
          id: "build",
          type: slow ? "desktop" : "bundle",
          engine: slow ? "@pipelab/plugin-electron/producer" : "@pipelab/core/bundle",
          ...(slow ? { input: { source: true } } : { inputs: [{ source: true }] }),
          config: {},
          targets: [{ id: target, config: {} }],
          ...(slow
            ? {
                beforeBuild: [
                  { id: "wait", enabled: true, command: 'node -e "setTimeout(() => {}, 60000)"' },
                ],
              }
            : {}),
        },
      ],
      destinations: [
        {
          id: "folder",
          provider: "@pipelab/core/destination/folder",
          enabled: true,
          config: {},
          slots: [
            {
              id: "output",
              enabled: true,
              input: { buildId: "build", targetId: target },
              config: { outputDir: join(sandbox.paths.output, "delivered") },
            },
          ],
        },
      ],
    };
    const file = join(sandbox.path, "release.json");
    await writeFile(file, JSON.stringify(config));
    return { file, config };
  }

  test("plans, executes, inspects, downloads, reruns and deletes through the executable", async () => {
    const { file, config } = await fixture();
    const planned = await cli("workflow", "run", file, "--dry-run", "--json");
    expect(JSON.parse(planned.stdout)).toMatchObject({
      schemaVersion: 1,
      type: "result",
      data: { id: config.id, status: "planned" },
    });

    const started = await cli("workflow", "run", file, "--json");
    const { runId } = JSON.parse(started.stdout).data;
    expect(runId).toMatch(/^[a-zA-Z0-9_][a-zA-Z0-9_-]*$/);
    const listed = await cli(
      "run",
      "list",
      "--workflow",
      config.id,
      "--status",
      "completed",
      "--json",
    );
    expect(JSON.parse(listed.stdout).data).toMatchObject([{ id: runId, status: "completed" }]);
    const terminalList = await cli("run", "list", "--workflow", config.id);
    expect(terminalList.stdout).toContain("RUN ID");
    expect(terminalList.stdout).toContain("✓ Completed");
    expect(terminalList.stdout).toContain(runId);

    const viewed = await cli("run", "view", runId, "--json", "--exit-status");
    expect(JSON.parse(viewed.stdout).data.deliveries).toMatchObject([{ status: "completed" }]);
    const terminalWatch = await cli("run", "watch", runId, "--compact");
    expect(terminalWatch.stdout).toContain("✓ Completed");
    expect(terminalWatch.stdout).not.toContain("schemaVersion");
    const finalWatch = await cli("run", "watch", runId, "--json");
    expect(JSON.parse(finalWatch.stdout)).toMatchObject({
      type: "result",
      data: { id: runId, status: "completed" },
    });
    const watched = await cli("run", "watch", runId, "--events");
    const events = watched.stdout
      .trim()
      .split("\n")
      .map((line) => JSON.parse(line));
    expect(events[0]).toMatchObject({ type: "step", data: { runId } });
    expect(events.at(-1)).toMatchObject({ type: "result", data: { status: "completed" } });
    const listing = await cli("run", "artifacts", runId, "--json");
    const artifacts = JSON.parse(listing.stdout).data;
    const archive = artifacts.find(
      (artifact: { descriptor: { container: string } }) =>
        artifact.descriptor.container === "archive",
    );
    expect(archive).toMatchObject({ availability: "local" });
    const fetched = await cli(
      "run",
      "download",
      runId,
      "--name",
      archive.id,
      "--dir",
      join(sandbox!.path, "downloads"),
      "--json",
    );
    const [{ path }] = JSON.parse(fetched.stdout).data;
    expect((await readFile(path)).subarray(0, 2).toString()).toBe("PK");

    const retried = await cli("run", "rerun", runId, "--confirm-deliveries", "--json");
    const newRun = JSON.parse(retried.stdout).data.runId;
    expect(newRun).not.toBe(runId);
    const attempt = await cli("run", "view", newRun, "--json");
    expect(JSON.parse(attempt.stdout).data.previousRunId).toBe(runId);
    await cli("run", "delete", runId, "--force", "--json");
    // Deleting a run removes its data; its summary stays in the history.
    const deleted = JSON.parse((await cli("run", "view", runId, "--json")).stdout).data;
    expect(deleted).toMatchObject({ dataDeleted: true, steps: [], artifacts: [] });
    const remaining = JSON.parse((await cli("run", "artifacts", runId, "--json")).stdout).data;
    expect(remaining).toEqual([]);
  }, 90_000);

  test("targets one destination step and retries only failed deliveries", async () => {
    const { file, config } = await fixture();
    const blocker = join(sandbox!.paths.output, "blocker");
    await writeFile(blocker, "file");
    const [existing] = config.destinations;
    config.destinations.push({
      ...existing,
      id: "retry",
      slots: [
        {
          ...existing.slots[0],
          config: { outputDir: join(blocker, "delivered") },
        },
      ],
    });
    await writeFile(file, JSON.stringify(config));

    const started = await cli("workflow", "run", file, "--no-fail-on-error", "--json");
    const { runId } = JSON.parse(started.stdout).data;
    const viewed = await cli("run", "view", runId, "--json");
    const { steps } = JSON.parse(viewed.stdout).data;
    const successfulStep = steps.find(
      (step: { destinationId?: string }) => step.destinationId === "folder",
    );

    const planned = await cli(
      "run",
      "rerun",
      runId,
      "--step",
      successfulStep.id,
      "--dry-run",
      "--json",
    );
    const plannedSteps = JSON.parse(planned.stdout).data.steps;
    expect(
      plannedSteps.filter((step: { destinationId?: string }) => step.destinationId),
    ).toMatchObject([{ destinationId: "folder" }]);

    await unlink(blocker);
    const retried = await cli("run", "rerun", runId, "--failed", "--confirm-deliveries", "--json");
    expect(JSON.parse(retried.stdout).data.result.deliveries).toMatchObject([
      { destinationId: "retry", status: "completed" },
    ]);
  }, 60_000);

  test("watches and cancels a detached workflow from separate processes", async () => {
    const { file } = await fixture(true);
    const launched = await cli("workflow", "run", file, "--detach", "--json");
    const { runId } = JSON.parse(launched.stdout).data;
    activeRun = runId;
    const watching = cli(
      "run",
      "watch",
      runId,
      "--events",
      "--exit-status",
      "--timeout",
      "25",
    ).then(
      () => {
        throw new Error("Expected watch to exit nonzero after cancellation.");
      },
      (error: unknown) => error,
    );
    const cancelled = await cli("run", "cancel", runId, "--json");
    expect(JSON.parse(cancelled.stdout).data).toEqual({ id: runId, cancellationRequested: true });
    expect(await watching).toMatchObject({
      code: 1,
      stdout: expect.stringContaining('"status":"cancelled"'),
    });
    activeRun = undefined;
  }, 60_000);

  test("omits startup notices from JSON output even when stdout and stderr are combined", async () => {
    sandbox = await createSandbox("cli-json-workflow-list");
    const { stdout, stderr } = await cli("workflow", "ls", "--json");
    expect(JSON.parse(stdout + stderr)).toEqual({ schemaVersion: 1, type: "result", data: [] });
  });

  test("reports unconfigured Cloud as a JSON error without a startup warning", async () => {
    sandbox = await createSandbox("cli-json-cloud-status");
    await expect(cli("settings", "cloud", "status", "--json")).rejects.toMatchObject({
      code: 1,
      stdout: expect.stringContaining('"code":"CLOUD_UNAVAILABLE"'),
      stderr: "",
    });
  });

  test("emits parseable errors for bad arguments", async () => {
    await fixture();
    await expect(cli("run", "list", "--limit", "zero", "--json")).rejects.toMatchObject({
      code: 1,
      stdout: expect.stringContaining('"code":"INVALID_ARGUMENTS"'),
    });
  });
});
