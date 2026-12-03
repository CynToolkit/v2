import { constants, createWriteStream } from "node:fs";
import { copyFile, cp, mkdir, mkdtemp, rm, stat } from "node:fs/promises";
import { basename, join, resolve } from "node:path";
import { pipeline } from "node:stream/promises";
import { setTimeout as delay } from "node:timers/promises";
import {
  activeWorkflowRunPid,
  BuildHistoryStorage,
  getPipelabCloudDownloadUrl,
  PipelabContext,
  requestWorkflowCancellation,
} from "@pipelab/core-node";
import type { BuildHistoryEntry } from "@pipelab/shared";
import { Option, type Command } from "commander";
import { getDefaultUserDataPath } from "../paths";
import { CliError, writeJson } from "../output";
import { rerunWorkflow, workflowReleaseOptions, workflowUserDataOption } from "./workflows";

const historyFor = (path?: string) =>
  new BuildHistoryStorage(new PipelabContext({ userDataPath: path || getDefaultUserDataPath() }));

export async function getRun(history: BuildHistoryStorage, id: string) {
  const run = await history.get(id);
  if (!run) throw new CliError("RUN_NOT_FOUND", `Run "${id}" was not found.`);
  return run;
}

function runSummary(run: BuildHistoryEntry) {
  return {
    id: run.id,
    projectId: run.projectId,
    workflowId: run.workflowId,
    workflowName: run.workflowName,
    status: run.status,
    version: run.version,
    startedAt: new Date(run.startTime).toISOString(),
    durationMs: run.duration,
    completedSteps: run.completedSteps,
    totalSteps: run.totalSteps,
    failedSteps: run.failedSteps,
    previousRunId:
      typeof run.metadata?.replay === "object" &&
      run.metadata.replay &&
      "previousRunId" in run.metadata.replay &&
      typeof run.metadata.replay.previousRunId === "string"
        ? run.metadata.replay.previousRunId
        : undefined,
  };
}

function printSummary(run: BuildHistoryEntry) {
  console.log(
    `${run.id}  ${run.status}  ${run.workflowName ?? run.workflowId ?? run.projectId}  ${new Date(run.startTime).toISOString()}`,
  );
}

function setExitStatus(run: BuildHistoryEntry, requested: boolean) {
  if (requested && run.status !== "completed" && run.status !== "running") process.exitCode = 1;
}

function positiveInteger(value: string) {
  const number = Number(value);
  if (!Number.isSafeInteger(number) || number < 1)
    throw new CliError("INVALID_ARGUMENTS", "Expected a positive integer.");
  return number;
}

const terminalSummary = (run: BuildHistoryEntry) => ({
  ...runSummary(run),
  error: run.error,
  steps: run.steps.map(({ logs: _logs, ...step }) => step),
  deliveries: run.deliveries ?? [],
  artifacts: run.artifacts ?? [],
});

async function listArtifacts(run: BuildHistoryEntry) {
  return Promise.all(
    (run.artifacts ?? []).map(async (artifact) => {
      const local =
        Boolean(artifact.path) &&
        (await stat(artifact.path).then(
          () => true,
          () => false,
        ));
      return {
        ...artifact,
        availability: local ? "local" : artifact.cloud ? "remote" : "missing",
      };
    }),
  );
}

export function registerRunCommands(program: Command) {
  const runs = program.command("run").description("Inspect and manage workflow runs");
  runs
    .command("list")
    .alias("ls")
    .description("List recent runs across the selected profile")
    .addOption(workflowUserDataOption())
    .option("--workflow <id-or-name>", "Filter by workflow ID or name")
    .option("--project <id>", "Filter by project ID")
    .addOption(
      new Option("--status <status>", "Filter by run status").choices([
        "running",
        "completed",
        "completed-with-errors",
        "failed",
        "cancelled",
      ]),
    )
    .option("--since <date>", "Include runs started at or after this ISO date or time")
    .option("-L, --limit <number>", "Maximum number of results", positiveInteger, 20)
    .action(async (_options, command: Command) => {
      const { userData, workflow, project, status, since, limit, json } = command.optsWithGlobals();
      const sinceTime = since === undefined ? -Infinity : Date.parse(since);
      if (Number.isNaN(sinceTime)) throw new CliError("INVALID_ARGUMENTS", "Invalid --since date.");
      const history = historyFor(userData);
      const entries = project ? await history.getByProject(project) : await history.getAll();
      const matches = entries
        .filter(
          (run) =>
            (!workflow || run.workflowId === workflow || run.workflowName === workflow) &&
            (!status || run.status === status) &&
            run.startTime >= sinceTime,
        )
        .toSorted((a, b) => b.startTime - a.startTime || a.id.localeCompare(b.id))
        .slice(0, limit);
      if (json) writeJson(matches.map(runSummary));
      else if (!matches.length) console.log("No runs found.");
      else matches.forEach(printSummary);
    });

  runs
    .command("view <id>")
    .description("View a run, its steps, or its captured logs")
    .addOption(workflowUserDataOption())
    .option("--step <id>", "Show a specific step")
    .option("--log", "Show captured logs")
    .option("--log-failed", "Show captured logs for failed steps and run-level errors")
    .option("--tail <number>", "Limit the number of log entries", positiveInteger)
    .option("--exit-status", "Exit nonzero if the finished run failed or was cancelled")
    .action(async (id, _options, command: Command) => {
      const { userData, step, log, logFailed, tail, exitStatus, json } = command.optsWithGlobals();
      const run = await getRun(historyFor(userData), id);
      const selectedStep = step ? run.steps.find((entry) => entry.id === step) : undefined;
      if (step && !selectedStep)
        throw new CliError("STEP_NOT_FOUND", `Step "${step}" was not found.`);
      if (tail !== undefined && !log && !logFailed)
        throw new CliError("INVALID_ARGUMENTS", "--tail requires --log or --log-failed.");
      if (log || logFailed) {
        const failedSteps = (selectedStep ? [selectedStep] : run.steps).filter(
          (entry) => entry.status === "failed",
        );
        const logs = logFailed
          ? [
              ...(!step ? run.logs.filter((entry) => entry.level === "error") : []),
              ...failedSteps.flatMap((entry) => entry.logs),
            ]
          : selectedStep
            ? selectedStep.logs
            : run.logs;
        const unique = [...new Map(logs.map((entry) => [entry.id, entry])).values()].sort(
          (a, b) => a.timestamp - b.timestamp,
        );
        const selected = tail === undefined ? unique : unique.slice(-tail);
        if (json)
          writeJson({
            id,
            logs: selected,
            error: selectedStep?.error ?? (!step ? run.error : undefined),
          });
        else {
          for (const entry of selected) console.log(entry.message);
          if (selectedStep?.error || (!step && run.error))
            console.log((selectedStep?.error ?? run.error)?.message);
        }
      } else if (json) {
        const summary = terminalSummary(run);
        writeJson(
          selectedStep ? { id, step: summary.steps.find((entry) => entry.id === step) } : summary,
        );
      } else {
        printSummary(run);
        if (run.duration !== undefined) console.log(`Duration: ${run.duration} ms`);
        for (const entry of selectedStep ? [selectedStep] : run.steps) {
          console.log(
            `  ${entry.status.padEnd(10)} ${entry.id}${entry.error ? ` (${entry.error.message})` : ""}`,
          );
        }
        if (!selectedStep) {
          for (const delivery of run.deliveries ?? [])
            console.log(
              `  ${delivery.status}  ${delivery.destinationName ?? delivery.destinationId}/${delivery.slotId}`,
            );
          for (const artifact of run.artifacts ?? [])
            console.log(`  Artifact ${artifact.id}  ${artifact.artifact}`);
          if (run.error) console.log(run.error.message);
        }
      }
      setExitStatus(run, exitStatus);
    });

  runs
    .command("watch <id>")
    .description("Watch a persisted run until it finishes")
    .addOption(workflowUserDataOption())
    .option("--compact", "Show active and failed steps only")
    .option("--exit-status", "Exit nonzero if the run failed or was cancelled")
    .option("-i, --interval <seconds>", "Seconds between checks", positiveInteger, 1)
    .option("--timeout <seconds>", "Stop waiting after this many seconds", positiveInteger)
    .option("--events", "Stream changed step and phase states as JSON Lines")
    .action(async (id, _options, command: Command) => {
      const { userData, compact, exitStatus, interval, timeout, events, json } =
        command.optsWithGlobals();
      const history = historyFor(userData);
      const context = new PipelabContext({ userDataPath: userData || getDefaultUserDataPath() });
      const observed = new Map<string, string>();
      const started = Date.now();
      while (true) {
        const run = await getRun(history, id);
        for (const step of run.steps) {
          const phases = step.phases?.map(({ id, status }) => ({ id, status }));
          const signature = JSON.stringify([step.status, phases]);
          if (observed.get(step.id) === signature) continue;
          observed.set(step.id, signature);
          if (events)
            writeJson({ runId: id, stepId: step.id, status: step.status, phases }, "step");
          else if (!json && (!compact || step.status === "running" || step.status === "failed"))
            console.log(
              `${step.status.padEnd(10)} ${step.id}${phases?.length ? `  ${phases.map(({ id, status }) => `${id}=${status}`).join(" ")}` : ""}`,
            );
        }
        if (run.status !== "running") {
          if (events || json) writeJson(terminalSummary(run));
          else printSummary(run);
          setExitStatus(run, exitStatus);
          return;
        }
        if (timeout !== undefined && Date.now() - started >= timeout * 1000)
          throw new CliError("WATCH_TIMEOUT", `Run "${id}" is still running.`);
        if (!(await activeWorkflowRunPid(context, id))) {
          await delay(350);
          const latest = await getRun(history, id);
          if (latest.status === "running" && !(await activeWorkflowRunPid(context, id)))
            throw new CliError("RUN_INTERRUPTED", `Run "${id}" has no active process.`);
          continue;
        }
        const remaining =
          timeout === undefined ? Infinity : timeout * 1000 - (Date.now() - started);
        await delay(Math.max(0, Math.min(interval * 1000, remaining)));
      }
    });

  runs
    .command("cancel <id>")
    .description("Request cancellation of an active run in this profile")
    .addOption(workflowUserDataOption())
    .action(async (id, _options, command: Command) => {
      const { userData, json } = command.optsWithGlobals();
      const run = await getRun(historyFor(userData), id);
      const context = new PipelabContext({ userDataPath: userData || getDefaultUserDataPath() });
      const requested =
        run.status === "running" && (await requestWorkflowCancellation(context, id));
      if (!requested) throw new CliError("RUN_NOT_ACTIVE", `Run "${id}" is not active.`);
      if (json) writeJson({ id, cancellationRequested: true });
      else console.log(`Cancellation requested for ${id}.`);
    });

  runs
    .command("delete <id>")
    .description("Delete one run and its managed files")
    .addOption(workflowUserDataOption())
    .option("-f, --force", "Confirm deletion")
    .action(async (id, _options, command: Command) => {
      const { userData, json, force } = command.optsWithGlobals();
      if (!force) throw new CliError("CONFIRMATION_REQUIRED", "Deleting a run requires --force.");
      const history = historyFor(userData);
      const run = await getRun(history, id);
      if (run.status === "running")
        throw new CliError("RUN_ACTIVE", "Wait for the run to finish before deleting it.");
      await history.deleteWithArtifacts(id, run.projectId);
      if (json) writeJson({ id, deleted: true });
      else console.log(`Deleted run ${id}.`);
    });

  runs
    .command("artifacts <id>")
    .description("List a run's retained artifacts")
    .addOption(workflowUserDataOption())
    .action(async (id, _options, command: Command) => {
      const { userData, json } = command.optsWithGlobals();
      const artifacts = await listArtifacts(await getRun(historyFor(userData), id));
      if (json) writeJson(artifacts);
      else if (!artifacts.length) console.log("No artifacts found.");
      else
        for (const artifact of artifacts)
          console.log(`${artifact.id}  ${artifact.artifact}  ${artifact.availability}`);
    });

  runs
    .command("download <id>")
    .description("Copy local or retrieve hosted artifacts")
    .addOption(workflowUserDataOption())
    .option("-D, --dir <path>", "Destination directory", ".")
    .option("-n, --name <id-or-name...>", "Select artifacts by ID or name")
    .action(async (id, _options, command: Command) => {
      const { userData, json, dir, name } = command.optsWithGlobals();
      const artifacts = await listArtifacts(await getRun(historyFor(userData), id));
      const names: string[] = name ?? [];
      for (const item of names) {
        if (!artifacts.some((artifact) => artifact.id === item || artifact.artifact === item))
          throw new CliError("ARTIFACT_NOT_FOUND", `Artifact "${item}" was not found.`);
      }
      const selected = artifacts.filter(
        (artifact) =>
          !names.length || names.includes(artifact.id) || names.includes(artifact.artifact),
      );
      if (!selected.length) throw new CliError("ARTIFACT_NOT_FOUND", "This run has no artifacts.");
      const missing = selected.filter((artifact) => artifact.availability === "missing");
      if (missing.length)
        throw new CliError(
          "ARTIFACT_UNAVAILABLE",
          "Selected artifacts are no longer available.",
          missing.map(({ id }) => id),
        );
      const context = new PipelabContext({ userDataPath: userData || getDefaultUserDataPath() });
      const root = resolve(dir);
      await mkdir(root, { recursive: true });
      const copied: { id: string; path: string }[] = [];
      for (const artifact of selected) {
        const artifactDir = await mkdtemp(join(root, "artifact-"));
        const name = basename(artifact.path) || "download";
        const path = join(artifactDir, name === "." || name === ".." ? "download" : name);
        try {
          if (artifact.availability === "local") {
            if ((await stat(artifact.path)).isDirectory())
              await cp(artifact.path, path, {
                recursive: true,
                errorOnExist: true,
                force: false,
                verbatimSymlinks: true,
              });
            else await copyFile(artifact.path, path, constants.COPYFILE_EXCL);
          } else if (artifact.cloud) {
            const response = await fetch(
              await getPipelabCloudDownloadUrl(context, artifact.cloud.hostedArtifactId),
            );
            if (!response.ok || !response.body)
              throw new CliError(
                "DOWNLOAD_FAILED",
                `Artifact download returned HTTP ${response.status}.`,
              );
            await pipeline(response.body, createWriteStream(path, { flags: "wx" }));
          }
          copied.push({ id: artifact.id, path });
        } catch (error) {
          await rm(artifactDir, { recursive: true, force: true });
          throw new CliError(
            "DOWNLOAD_FAILED",
            `Could not download artifact "${artifact.id}".`,
            { downloaded: copied },
            { cause: error },
          );
        }
      }
      if (json) writeJson(copied);
      else for (const artifact of copied) console.log(artifact.path);
    });

  const rerun = runs
    .command("rerun <id>")
    .description("Run the recorded workflow again as a linked attempt")
    .addOption(workflowUserDataOption())
    .option("--failed", "Retry failed or skipped destinations and rebuild their dependencies")
    .option("--step <id>", "Retry a specific destination step and its build dependencies")
    .option("--confirm-deliveries", "Confirm that the retry can publish releases")
    .option("--dry-run", "Preview this retry without executing it")
    .option("--detach", "Return once the new attempt has started");
  workflowReleaseOptions().forEach((option) => rerun.addOption(option));
  rerun.action(async (id, _options, command: Command) => {
    const options = command.optsWithGlobals();
    await rerunWorkflow(await getRun(historyFor(options.userData), id), options);
  });
}
